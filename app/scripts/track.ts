/**
 * Infinite horizontal track for the home page.
 *
 * The track holds three identical copies of the slides. Position wraps inside the
 * middle copy, so the loop has no visible seam. Position is stored in slide units,
 * so a resize keeps the same slide in view, and drag, wheel and keys share one value.
 *
 * The slide in the centre is the hot one. Wheel, drag and arrows move the track, and it
 * settles on the nearest slide, so one slide is always centred. Each slide keeps its
 * 480 px slot whatever its width, so a grown card never moves its neighbours. The first
 * press on a visual opens its slide vertically at its own width; the second widens it to
 * six columns about its centre; the third closes it. The cursor label on each visual
 * reads Open, Expand or Close to match. While a slide is open the track is locked: a
 * vertical wheel scrolls that slide with smooth momentum, and the reader closes it before moving
 * left or right.
 */

import gsap from 'gsap'
import {CustomEase} from 'gsap/CustomEase'
import Lenis from 'lenis'
import {swapGlyph} from './expand'

const DESKTOP_QUERY = '(min-width: 900px)'
/** How quickly the track catches up with its target. Higher is snappier. */
const EASE = 9
/** Pointer movement, in px, before a press counts as a drag rather than a click. */
const DRAG_THRESHOLD = 5
/** The release speed is read from the last 100 ms of a drag. */
const GLIDE_WINDOW = 100
/** A release carries the track on for this many seconds of its speed... */
const GLIDE_SECONDS = 0.3
/** ...but never by more than this many slides. */
const GLIDE_CAP = 2
/** Time the glide takes to run out, in seconds. */
const GLIDE_TIME = 0.9
/** After the last wheel step, the track waits this many ms, then settles on the nearest slide. */
const WHEEL_SETTLE = 160
/** How long an open card's smooth scroll takes to settle, in seconds. The same as the page's own smooth scroll. */
const CARD_SCROLL_SECONDS = 1.1
/** How far a home picture drifts against its frame, as a share of how far its slide sits from the centre. */
const PARALLAX_SHIFT = 0.12
/** Each picture is enlarged by this factor, so the drift never shows an edge. */
const PARALLAX_SCALE = 1.25

const wrap = (value: number, size: number): number => ((value % size) + size) % size

gsap.registerPlugin(CustomEase)
/** A fluid ease, cubic-bezier(0.65, 0, 0.35, 1): it starts and ends gently, so the card grows without a jump. */
CustomEase.create('fluid', 'M0,0 C0.65,0 0.35,1 1,1')

/** Card move on open and close, in seconds. Long enough to read as one smooth motion. */
const SHIFT_TIME = 0.6
/** Opening: content starts this many px below its place and rises into it. */
const RISE = 48
/** Opening: the easing of the content's rise. */
const RISE_EASE = 'expo.out'
/** Gap between the parts of the content as they rise, in seconds. */
const STAGGER = 0.05
/** Opening: content fades in over FADE_TIME, starting FADE_DELAY seconds after the card starts to move. */
const FADE_TIME = 0.32
const FADE_DELAY = 0.1
const FADE_EASE = 'power2.out'
/** Closing: the content fades out over LEAVE_TIME seconds, while the card scrolls back to its hero. */
const LEAVE_TIME = 0.3
const LEAVE_EASE = 'power2.inOut'
/** Closing: the card scrolls back to the top, so it returns to its tile showing the hero. */
const SCROLL_BACK_TIME = 0.5
const SCROLL_BACK_EASE = 'fluid'

interface Card {
  zoom: HTMLElement
  media: HTMLElement
}

interface Box {
  top: number
  height: number
  width: number
  media: number
}

const cardOf = (slide: HTMLElement): Card | null => {
  const zoom = slide.querySelector<HTMLElement>('.zoom')
  const media = slide.querySelector<HTMLElement>('.media')
  return zoom && media ? {zoom, media} : null
}

/** The content under the card when it is open: caption with its close button, synopsis and each shot. */
const belowCard = (slide: HTMLElement): HTMLElement[] =>
  Array.from(slide.querySelectorAll<HTMLElement>('.caption, .synopsis, .shot'))

/** Where the card is drawn now, transform included, and its size. */
const boxOf = (card: Card): Box => ({
  top: card.zoom.getBoundingClientRect().top,
  height: card.zoom.offsetHeight,
  width: card.zoom.offsetWidth,
  media: card.media.offsetHeight,
})

/** A card's state: closed, open (its own width, taller), or expanded (six columns). */
type CardState = 'closed' | 'open' | 'expanded'

/** The text of each visual's cursor label, by the state of its card. */
const LABEL: Record<CardState, string> = {closed: 'Open', open: 'Expand', expanded: 'Close'}

function stateOf(slide: HTMLElement): CardState {
  if (!slide.classList.contains('is-open')) return 'closed'
  return slide.classList.contains('is-expanded') ? 'expanded' : 'open'
}

/** Writes the label text on every visual of a slide, to match the slide's state. */
function paintLabels(slide: HTMLElement, instant = false): void {
  const text = LABEL[stateOf(slide)]
  slide.querySelectorAll<HTMLElement>('.open-glyph').forEach((glyph) => swapGlyph(glyph, text, instant))
}

/** Stops any open or close move on a slide and clears its inline styles, so the next move starts from rest. */
function settleSlide(slide: HTMLElement): void {
  const card = cardOf(slide)
  const targets = belowCard(slide)
  if (card) targets.push(card.zoom, card.media)
  gsap.killTweensOf(targets)
  gsap.set(targets, {clearProps: 'transform,opacity,height,width,marginLeft'})
  slide.classList.remove('is-open', 'is-expanded')
  paintLabels(slide, true)
}

export function initTrack(): () => void {
  const stage = document.querySelector<HTMLElement>('[data-stage]')
  const track = stage?.querySelector<HTMLElement>('[data-track]')
  if (!stage || !track) return () => {}

  const stageEl: HTMLElement = stage
  const trackEl: HTMLElement = track
  const slides = Array.from(trackEl.querySelectorAll<HTMLElement>('[data-slide]'))
  const perSet = Number(trackEl.dataset.perSet)
  if (slides.length < 3 || !(perSet > 0)) return () => {}

  const desktop = window.matchMedia(DESKTOP_QUERY)
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

  // Geometry in CSS px, measured from the DOM.
  let step = 1
  let slideWidth = 0
  let stageWidth = 0

  // Position in slide units. Positive moves the track left, forward through the work.
  let target = 0
  let current = 0

  // Per-slide state: bit 1 = hot, bit 2 = far. Classes change only when a bit flips.
  const flags = new Uint8Array(slides.length)
  let applied = Number.NaN
  // Each slide's home picture, and the transform last written to it.
  const covers = slides.map((slide) => slide.querySelector<HTMLElement>('.media > .cover'))
  const coverApplied: string[] = new Array<string>(slides.length).fill('')

  let frame = 0
  let last = 0

  // Open slides, keyed by column. The track is locked while any slide is open.
  const openColumns = new Set<number>()
  // Columns whose close move is running: the content leaves, then the card returns to its slide.
  const closingColumns = new Set<number>()
  // The timeline moving each column's card, so a new move can stop the one that is running.
  const motions = new Map<number, gsap.core.Timeline>()

  function stopMotion(column: number): void {
    motions.get(column)?.kill()
    motions.delete(column)
  }

  /** Forgets a column's timeline once it has finished, unless a newer move has replaced it. */
  function forget(column: number, timeline: gsap.core.Timeline): void {
    if (motions.get(column) === timeline) motions.delete(column)
  }

  let dragging = false
  let dragMoved = false
  let dragStartX = 0
  let dragStartTarget = 0
  let samples: Array<{time: number; x: number}> = []
  let glideTween: gsap.core.Tween | null = null
  let settleTimer: ReturnType<typeof setTimeout> | undefined

  // The constructor checked that there are at least three slides, so every index used here exists.
  const at = (index: number): HTMLElement => slides[index] as HTMLElement

  /** The copies of one slide: the same project in each set of the track. */
  function copiesOf(slide: HTMLElement): HTMLElement[] {
    const index = slides.indexOf(slide)
    if (index < 0) return [slide]
    const copies: HTMLElement[] = []
    for (let k = index % perSet; k < slides.length; k += perSet) copies.push(at(k))
    return copies
  }

  /** The column a slide sits in. Its copies share one column, so they share one open state. */
  function columnOf(slide: HTMLElement): number {
    return slides.indexOf(slide) % perSet
  }

  /** The column of the slide that sits in the centre when the track is at rest on a slide. */
  const hotColumn = (): number => (wrap(Math.round(target), perSet) + 1) % perSet

  /** The track shows the open state (cursor, arrows hidden) while any slide is open. */
  function syncOpenClass(): void {
    stageEl.classList.toggle('has-open', openColumns.size > 0)
  }

  /**
   * Sets the state of a slide and each of its copies, and paints their labels to match. The track
   * wraps between copies, so a copy that comes into view must already be in the same state as the
   * slide the reader acted on.
   */
  function setState(slide: HTMLElement, state: CardState, instant = true): void {
    for (const copy of copiesOf(slide)) {
      copy.classList.toggle('is-open', state !== 'closed')
      copy.classList.toggle('is-expanded', state === 'expanded')
      paintLabels(copy, instant)
    }
  }

  /** Settles a slide and each of its copies, so none keeps an open or close move running. */
  function settleTile(slide: HTMLElement): void {
    for (const copy of copiesOf(slide)) settleSlide(copy)
  }

  /** The card's scroll position is shared by its copies, so a copy that comes into view matches. */
  function syncScroll(slide: HTMLElement, top: number): void {
    for (const copy of copiesOf(slide)) {
      const zoom = copy.querySelector<HTMLElement>('.zoom')
      if (zoom && zoom.scrollTop !== top) zoom.scrollTop = top
    }
  }

  function setTarget(value: number): void {
    target = value
    kick()
  }

  /** Brings the track to rest on the nearest slide, so one slide is always centred. A locked track stays put. */
  function settleOnCentre(): void {
    if (openColumns.size > 0) return
    setTarget(Math.round(target))
  }

  /** Waits for a wheel to stop, then settles on the nearest slide. */
  function settleSoon(): void {
    clearTimeout(settleTimer)
    settleTimer = setTimeout(settleOnCentre, WHEEL_SETTLE)
  }

  /** True when a vertical wheel over an open card should scroll that card rather than the track. */
  function cardScrollsFor(node: EventTarget | null, deltaY: number): boolean {
    const zoom = node instanceof Element ? node.closest<HTMLElement>('.zoom') : null
    const owner = zoom?.closest<HTMLElement>('[data-slide]')
    if (!zoom || !owner?.classList.contains('is-open')) return false
    const room = deltaY > 0 ? zoom.scrollHeight - zoom.clientHeight - zoom.scrollTop : zoom.scrollTop
    return room > 1
  }

  function measure(): void {
    stageWidth = stageEl.clientWidth
    slideWidth = at(0).offsetWidth
    step = Math.max(1, at(1).offsetLeft - at(0).offsetLeft)
  }

  /** A slide's value by index, clamped to the track's ends. */
  const sample = (values: number[], index: number): number => values[Math.min(index, values.length - 1)] ?? 0

  /**
   * Parallax on a home picture: it drifts against its frame as the track moves. A slide far from the
   * centre drifts further, so the pictures move at different speeds, like a slideshow's inner layer.
   */
  function parallax(k: number, offset: number): void {
    const cover = covers[k]
    if (!cover) return
    const still = reduceMotion.matches
    const reach = ((PARALLAX_SCALE - 1) * slideWidth) / 2
    const shift = still ? 0 : Math.min(reach, Math.max(-reach, -offset * PARALLAX_SHIFT))
    const value = `translate3d(${shift.toFixed(2)}px, 0, 0) scale(${still ? 1 : PARALLAX_SCALE})`
    if (value === coverApplied[k]) return
    coverApplied[k] = value
    cover.style.transform = value
  }

  function render(): void {
    if (!desktop.matches) return

    // Where each slide is laid out now. Slides keep their place when one opens, because an open
    // slide grows visually about its centre, so the track does not move.
    const lefts = slides.map((slide) => slide.offsetLeft)

    // The focus is a fractional slide index in the middle copy. Its place is read from the laid-out
    // positions, so the track moves smoothly between slides.
    const focus = perSet + 1 + wrap(current, perSet)
    const i = Math.floor(focus)
    const f = focus - i
    const a = sample(lefts, i)
    const b = sample(lefts, i + 1)
    const left = a + (b - a) * f
    // The focus slide is centred in the stage.
    const translate = stageWidth / 2 - left - slideWidth / 2

    if (translate !== applied) {
      trackEl.style.transform = `translate3d(${translate}px, 0, 0)`
      applied = translate
    }

    // The hot slide is the one whose centre sits in the middle of the stage.
    const hot = Math.round(focus)
    const centre = stageWidth / 2
    for (let k = 0; k < slides.length; k++) {
      const x = sample(lefts, k) + translate
      parallax(k, x + slideWidth / 2 - centre)
      const far = Math.abs(x + slideWidth / 2 - centre) > centre + slideWidth
      const flag = (k === hot ? 1 : 0) | (far ? 2 : 0)
      if (flag !== flags[k]) {
        flags[k] = flag
        at(k).classList.toggle('is-hot', (flag & 1) !== 0)
        at(k).classList.toggle('is-far', (flag & 2) !== 0)
      }
    }
  }

  function tick(now: number): void {
    frame = 0
    const dt = last === 0 ? 1 / 60 : Math.min((now - last) / 1000, 0.1)
    last = now

    const blend = reduceMotion.matches ? 1 : 1 - Math.exp(-EASE * dt)
    current += (target - current) * blend
    if (Math.abs(target - current) < 0.0005) current = target

    render()

    // Stop the loop once the track has settled, so an idle page does no work.
    if (current !== target) {
      frame = requestAnimationFrame(tick)
    } else {
      last = 0
    }
  }

  function kick(): void {
    if (frame) return
    last = 0
    frame = requestAnimationFrame(tick)
  }

  function stopGlide(): void {
    glideTween?.kill()
    glideTween = null
  }

  /** Opens one slide. Its card grows about its centre, and its neighbours stay where they are. */
  /**
   * An open card scrolls with its own Lenis instance, so its wheel has momentum and weight. The card is
   * the wrapper, and the page's smooth scroll ignores the stage, so only this instance moves the card.
   */
  const cardScrolls = new Map<HTMLElement, {lenis: Lenis; tick: (time: number) => void; observer: ResizeObserver}>()

  function startCardScroll(zoom: HTMLElement): void {
    // Only the desktop track scrolls a card. On narrow screens the card is not a scroller, and the page's
    // smooth scroll (site.ts) takes its gestures instead.
    if (!desktop.matches || reduceMotion.matches || cardScrolls.has(zoom)) return
    const lenis = new Lenis({wrapper: zoom, content: zoom, duration: CARD_SCROLL_SECONDS, smoothWheel: true})
    const tick = (time: number) => lenis.raf(time * 1000)
    gsap.ticker.add(tick)
    // The card's own size does not change as its images load, so its children are watched instead.
    const observer = new ResizeObserver(() => lenis.resize())
    for (const child of Array.from(zoom.children)) observer.observe(child)
    cardScrolls.set(zoom, {lenis, tick, observer})
  }

  function stopCardScroll(zoom: HTMLElement): void {
    const scroll = cardScrolls.get(zoom)
    if (!scroll) return
    scroll.observer.disconnect()
    gsap.ticker.remove(scroll.tick)
    scroll.lenis.destroy()
    cardScrolls.delete(zoom)
  }

  function openTile(slide: HTMLElement): void {
    const column = columnOf(slide)
    if (openColumns.has(column)) return
    // A slide that is still closing reopens from where it is: its close stops first.
    if (closingColumns.has(column)) {
      stopMotion(column)
      settleTile(slide)
      closingColumns.delete(column)
    }

    const card = cardOf(slide)
    const animate = desktop.matches && !reduceMotion.matches
    // Where the card is drawn before the layout changes. A card lifted by hover starts from there.
    const before = card && animate ? boxOf(card) : null
    const below = belowCard(slide)
    // Content keeps the opacity it has now, so a hovered caption does not blink out on open.
    // A part that is hidden before the open starts at 0.
    const startOpacity = below.map((el) => (el.getClientRects().length === 0 ? 0 : Number(getComputedStyle(el).opacity)))
    if (card) gsap.killTweensOf([card.zoom, card.media, ...below])

    openColumns.add(column)
    // A pending settle or glide belongs to the track, which locks now, so it must not run.
    stopGlide()
    clearTimeout(settleTimer)
    setState(slide, 'open')
    syncOpenClass()
    if (card) gsap.set(card.zoom, {clearProps: 'transform'})

    if (card && before) {
      const after = boxOf(card)
      // One timeline runs the opening. The card glides up from where it was, its content rises into place
      // part by part, and the content fades in just behind it.
      const opening = gsap.timeline({onComplete: () => forget(column, opening)})
      opening
        .fromTo(
          card.zoom,
          {y: before.top - after.top, height: before.height, width: before.width, marginLeft: 0},
          {
            y: 0,
            height: after.height,
            width: after.width,
            marginLeft: -(after.width - before.width) / 2,
            duration: SHIFT_TIME,
            ease: 'fluid',
            clearProps: 'transform,height,width,marginLeft',
          },
          0,
        )
        .fromTo(card.media, {height: before.media}, {height: after.media, duration: SHIFT_TIME, ease: 'fluid', clearProps: 'height'}, 0)
        .fromTo(below, {y: RISE}, {y: 0, duration: SHIFT_TIME, ease: RISE_EASE, stagger: STAGGER, clearProps: 'transform'}, 0)
        .fromTo(
          below,
          {opacity: (index: number) => startOpacity[index] ?? 0},
          {opacity: 1, duration: FADE_TIME, ease: FADE_EASE, stagger: STAGGER, clearProps: 'opacity'},
          FADE_DELAY,
        )
      motions.set(column, opening)
    }

    syncScroll(slide, 0)
    if (card) startCardScroll(card.zoom)
    slide.querySelector<HTMLElement>('[data-close]')?.focus({preventScroll: true})
  }

  /**
   * Closes one slide. Two timelines run it. The first fades the content out while the card scrolls back to
   * its hero, so the card always returns showing the top of its image. The second returns the card to its
   * tile. The track unlocks once no slide is open.
   */
  function closeTile(slide: HTMLElement): void {
    const column = columnOf(slide)
    if (!openColumns.has(column)) return
    openColumns.delete(column)

    const card = cardOf(slide)
    if (card) stopCardScroll(card.zoom)
    stopMotion(column)
    if (!card || !(desktop.matches && !reduceMotion.matches)) {
      syncScroll(slide, 0)
      setState(slide, 'closed')
      syncOpenClass()
      return
    }

    closingColumns.add(column)
    // The open card as it is drawn now. The card returns from this box to its place in the row.
    const open = boxOf(card)
    const below = belowCard(slide)

    const leaving = gsap.timeline({
      onComplete: () => {
        closingColumns.delete(column)
        // The scroll is back at the hero before the card is drawn in its row.
        syncScroll(slide, 0)
        setState(slide, 'closed')
        syncOpenClass()
        gsap.set(below, {clearProps: 'transform,opacity'})
        const rest = boxOf(card)
        // Starts where the open card was, so it glides down from the top and narrows about its centre.
        const returning = gsap.timeline({onComplete: () => forget(column, returning)})
        returning
          .fromTo(
            card.zoom,
            {y: open.top - rest.top, height: open.height, width: open.width, marginLeft: -(open.width - rest.width) / 2},
            {
              y: 0,
              height: rest.height,
              width: rest.width,
              marginLeft: 0,
              duration: SHIFT_TIME,
              ease: 'fluid',
              clearProps: 'transform,height,width,marginLeft',
            },
            0,
          )
          .fromTo(card.media, {height: open.media}, {height: rest.media, duration: SHIFT_TIME, ease: 'fluid', clearProps: 'height'}, 0)
        motions.set(column, returning)
      },
    })
    leaving
      .to(below, {opacity: 0, duration: LEAVE_TIME, ease: LEAVE_EASE, overwrite: 'auto'}, 0)
      .to(card.zoom, {scrollTop: 0, duration: SCROLL_BACK_TIME, ease: SCROLL_BACK_EASE}, 0)
    motions.set(column, leaving)
  }

  /**
   * Expands an open card to six columns. Its neighbours stay where they are. The width
   * tweens from the open width, so the card widens from where it is.
   */
  function expandTile(slide: HTMLElement): void {
    const column = columnOf(slide)
    if (!openColumns.has(column) || closingColumns.has(column)) return
    if (slide.classList.contains('is-expanded')) return

    const card = cardOf(slide)
    if (!card || !(desktop.matches && !reduceMotion.matches)) {
      setState(slide, 'expanded', false)
      return
    }

    const before = boxOf(card)
    const beforeMargin = parseFloat(getComputedStyle(card.zoom).marginLeft)
    gsap.killTweensOf(card.zoom)
    // The class change widens the card at once, so the tween starts from the width it had.
    setState(slide, 'expanded', false)
    const after = boxOf(card)
    const afterMargin = parseFloat(getComputedStyle(card.zoom).marginLeft)
    gsap.fromTo(
      card.zoom,
      {width: before.width, marginLeft: beforeMargin},
      {
        width: after.width,
        marginLeft: afterMargin,
        duration: SHIFT_TIME,
        ease: 'fluid',
        clearProps: 'width,marginLeft',
      },
    )
  }

  /** Closes the most recently opened slide, on the copy that is in view. */
  function closeLast(): void {
    const column = Array.from(openColumns).pop()
    if (column === undefined) return
    const copies = copiesOf(at(column))
    closeTile(copies.find((copy) => !copy.classList.contains('is-far')) ?? at(column))
  }

  /** Moves the track so that a slide is centred, the shorter way round the loop. */
  function centreSlide(slide: HTMLElement): void {
    stopGlide()
    let delta = columnOf(slide) - hotColumn()
    if (delta > perSet / 2) delta -= perSet
    if (delta < -perSet / 2) delta += perSet
    setTarget(Math.round(target) + delta)
  }

  /**
   * Carries a drag on past its release, with the speed of the last 100 ms. A pointer that
   * stopped before release does not glide. Returns false when there is no glide, so the caller
   * can settle on the nearest slide at once.
   */
  function glideAfterRelease(now: number): boolean {
    if (reduceMotion.matches || samples.length < 2) return false
    const newest = samples[samples.length - 1]
    if (!newest || now - newest.time > GLIDE_WINDOW) return false

    const recent = samples.filter((sample) => now - sample.time <= GLIDE_WINDOW)
    const first = recent[0]
    const latest = recent[recent.length - 1]
    if (recent.length < 2 || !first || !latest) return false

    const seconds = Math.max((latest.time - first.time) / 1000, 0.016)
    // The track moves against the pointer, so its speed is in slide units per second, reversed.
    const speed = -((latest.x - first.x) / seconds) / step
    const distance = Math.max(-GLIDE_CAP, Math.min(GLIDE_CAP, speed * GLIDE_SECONDS))
    if (Math.abs(distance) < 0.01) return false

    const from = target
    const position = {value: from}
    glideTween = gsap.to(position, {
      value: from + distance,
      duration: GLIDE_TIME,
      ease: 'power3.out',
      onUpdate: () => {
        setTarget(position.value)
      },
      onComplete: settleOnCentre,
    })
    return true
  }

  // Wheel: while the track is free it moves sideways, and settles on the nearest slide once the wheel
  // stops. With a slide open the track is locked: a vertical wheel scrolls that slide's content, and
  // only while the content can scroll.
  stageEl.addEventListener(
    'wheel',
    (event) => {
      if (!desktop.matches) return
      if (openColumns.size > 0) {
        if (!cardScrollsFor(event.target, event.deltaY)) event.preventDefault()
        return
      }
      const horizontal = Math.abs(event.deltaX) > Math.abs(event.deltaY)
      event.preventDefault()
      stopGlide()
      const delta = horizontal ? event.deltaX : event.deltaY
      setTarget(target + delta / step)
      settleSoon()
    },
    {passive: false},
  )

  // A card's scroll is shared by its copies, so the same place shows whichever copy is in view.
  stageEl.addEventListener(
    'scroll',
    (event) => {
      const zoom = event.target instanceof HTMLElement ? event.target : null
      const owner = zoom?.closest<HTMLElement>('[data-slide]')
      if (!zoom?.classList.contains('zoom') || !owner?.classList.contains('is-open')) return
      syncScroll(owner, zoom.scrollTop)
    },
    true,
  )

  // Drag: pointer moves the track one-to-one. On release it glides on by a short distance, then
  // settles on the nearest slide. A track locked by an open slide does not drag.
  stageEl.addEventListener('pointerdown', (event) => {
    dragMoved = false
    if (!desktop.matches || event.button !== 0 || openColumns.size > 0) return
    stopGlide()
    // Slide buttons are allowed here. A press that never passes the threshold stays a click.
    dragging = true
    dragStartX = event.clientX
    dragStartTarget = target
    samples = []
  })

  stageEl.addEventListener('pointermove', (event) => {
    if (!dragging) return
    const dx = event.clientX - dragStartX
    if (!dragMoved && Math.abs(dx) > DRAG_THRESHOLD) {
      dragMoved = true
      // Capture only once it is a drag, so taps still reach the slide's buttons.
      stageEl.setPointerCapture(event.pointerId)
      stageEl.classList.add('is-dragging')
    }
    if (dragMoved) {
      samples.push({time: event.timeStamp, x: event.clientX})
      if (samples.length > 30) samples.shift()
      setTarget(dragStartTarget - dx / step)
    }
  })

  const endDrag = (event: PointerEvent): void => {
    if (!dragging) return
    dragging = false
    stageEl.classList.remove('is-dragging')
    if (dragMoved && !glideAfterRelease(event.timeStamp)) settleOnCentre()
  }
  stageEl.addEventListener('pointerup', endDrag)
  stageEl.addEventListener('pointercancel', endDrag)

  // A drag should not also count as a click on a slide's button.
  stageEl.addEventListener(
    'click',
    (event) => {
      if (!dragMoved) return
      event.preventDefault()
      event.stopPropagation()
    },
    true,
  )

  // Open a slide, or close it. A click on a side slide centres it first; the next click opens it.
  // While a slide is open the other slides take no clicks.
  trackEl.addEventListener('click', (event) => {
    const element = event.target as Element
    const owner = element.closest<HTMLElement>('[data-slide]')
    const ownerOpen = owner?.classList.contains('is-open') === true

    // A visual's label acts on its card's state: Open, then Expand, then Close.
    const action = element.closest<HTMLElement>('[data-action]')
    if (action) {
      const slide = action.closest<HTMLElement>('[data-slide]')
      if (!slide || (openColumns.size > 0 && !slide.classList.contains('is-open'))) return
      if (desktop.matches && columnOf(slide) !== hotColumn()) {
        centreSlide(slide)
        return
      }
      const state = stateOf(slide)
      if (state === 'closed') openTile(slide)
      else if (state === 'open') expandTile(slide)
      else closeTile(slide)
      return
    }

    const opener = element.closest<HTMLElement>('[data-open]')
    if (opener) {
      const slide = opener.closest<HTMLElement>('[data-slide]')
      if (!slide || slide.classList.contains('is-open') || openColumns.size > 0) return
      if (desktop.matches && columnOf(slide) !== hotColumn()) {
        centreSlide(slide)
        return
      }
      openTile(slide)
      return
    }
    if (element.closest('[data-close]') && owner && ownerOpen) closeTile(owner)
  })

  // Arrow buttons step the track one slide either way, from the nearest rest position.
  stageEl.querySelectorAll<HTMLElement>('[data-track-step]').forEach((button) => {
    button.addEventListener('click', () => {
      if (!desktop.matches || openColumns.size > 0) return
      stopGlide()
      setTarget(Math.round(target) + Number(button.dataset.trackStep))
    })
  })

  window.addEventListener('keydown', (event) => {
    if (!desktop.matches) return
    // Escape closes the open slide. With a slide open, the arrow keys do nothing: close it first.
    if (event.key === 'Escape') {
      if (openColumns.size > 0) closeLast()
      return
    }
    if (openColumns.size > 0) return
    if (event.key === 'ArrowRight') {
      stopGlide()
      setTarget(Math.round(target) + 1)
    } else if (event.key === 'ArrowLeft') {
      stopGlide()
      setTarget(Math.round(target) - 1)
    }
  })

  window.addEventListener('resize', () => {
    measure()
    render()
  })
  desktop.addEventListener('change', () => {
    measure()
    render()
  })

  measure()
  render()

  return () => {
    for (const zoom of Array.from(cardScrolls.keys())) stopCardScroll(zoom)
  }
}
