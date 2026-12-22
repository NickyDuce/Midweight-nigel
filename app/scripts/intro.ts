import gsap from 'gsap'
import {CustomEase} from 'gsap/CustomEase'
import {SplitText} from 'gsap/SplitText'
import {createArc, type Arc} from './arc-transition'

gsap.registerPlugin(CustomEase, SplitText)
// The slideshow ease of the reference: the same curve as its loader and slide wipe.
CustomEase.create('slideshow-wipe', '0.625, 0.05, 0, 1')

/** The name starts at half its grown size, centred on the screen. home.css sets the grown size (25 px on a desktop). */
const START_SCALE = 0.5

/** The site's own chrome: the header with the core navigation, Lets Connect and Site Controls, and the mobile shell. */
const CHROME = '.site-header, .shell-frame, .mshell'

// The sequence plays once per page load. A later visit to the home page in the same session skips it.
let played = false

export interface IntroHooks {
  /** Called as the sequence starts, so the smooth scroll can pause. */
  onStart?: () => void
  /** Called when the sequence has ended and the page is free. */
  onEnd?: () => void
  /** Called once, on the hold scene, with the visitor's choice for the music player. */
  onMusic?: (on: boolean) => void
  /** Called when the sequence does not play, or stops before the choice, so the music goes back to its default. */
  onRelease?: () => void
}

/** Whether the sequence plays on this visit: it has not played yet this session, and motion is allowed. */
export function introWillPlay(): boolean {
  return !played && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** The box of the text itself. An element's box is taller than its glyphs, so the element box is not used for centring. */
function textBox(el: HTMLElement): DOMRect {
  const range = document.createRange()
  range.selectNodeContents(el)
  return range.getBoundingClientRect()
}

/** The wordmark's text as it sits in the header: the desktop name, or the mobile wordmark. */
function wordmarkBox(): DOMRect | null {
  for (const selector of ['.home-name', '.mshell-wordmark']) {
    const el = document.querySelector<HTMLElement>(selector)
    if (!el) continue
    const box = textBox(el)
    if (box.width > 0 && box.height > 0) return box
  }
  return null
}

/**
 * The opening sequence for the home page, on the #a2e3ff plate. Scene one: the name reveals small in the centre, grows,
 * and moves to the wordmark's place at the top left. Scene two: the three titles reveal on one line under a mask. Scene
 * three: the site's header, controls and footer reveal over the plate, and the name hands over to the wordmark. Scene
 * four holds on the music toggle. The choice starts the arc, which covers the plate in the home page's white, and then
 * the home images slide in. Returns a cleanup that stops the sequence if the page unmounts.
 */
export function initIntro(hooks: IntroHooks = {}): () => void {
  const intro = document.querySelector<HTMLElement>('[data-intro]')
  const name = intro?.querySelector<HTMLElement>('[data-intro-name]') ?? null
  const arcWrap = intro?.querySelector<HTMLElement>('[data-arc-scroll-transition]') ?? null
  if (!intro || !name || !arcWrap) {
    hooks.onRelease?.()
    return () => {}
  }
  if (!introWillPlay()) {
    intro.hidden = true
    hooks.onRelease?.()
    return () => {}
  }
  played = true
  hooks.onStart?.()

  const titles = Array.from(intro.querySelectorAll<HTMLElement>('[data-intro-title]'))
  const choice = intro.querySelector<HTMLElement>('[data-intro-choice]')
  const toggle = intro.querySelector<HTMLElement>('.intro__toggle')
  const buttons = Array.from(intro.querySelectorAll<HTMLButtonElement>('[data-intro-music]'))
  const chrome = Array.from(document.querySelectorAll<HTMLElement>(CHROME))
  // The desktop footer's copy, and the mobile footer's copy, which reveal together in scene three.
  const footerCopy = Array.from(document.querySelectorAll<HTMLElement>('.shell-footer__copy, .mshell-footer__copy'))

  let cancelled = false
  let decided = false
  let ended = false
  let scenes: gsap.core.Timeline | undefined
  let exit: gsap.core.Timeline | undefined
  let arc: Arc | undefined
  let splits: SplitText[] = []

  // The visitor's choice: the music follows it, and the arc plays from the hold scene into the home page.
  const choose = (on: boolean) => {
    if (decided || !exit) return
    decided = true
    buttons.forEach((button) => (button.disabled = true))
    scenes?.progress(1)
    hooks.onMusic?.(on)
    exit.play()
  }

  const onButton = (event: Event) => {
    const button = event.currentTarget as HTMLElement
    choose(button.dataset.introMusic === 'on')
  }

  const play = (): void => {
    const titleSplit = new SplitText(titles, {type: 'words', mask: 'words'})
    const nameSplit = new SplitText(name, {type: 'words', mask: 'words'})
    splits = [nameSplit, titleSplit]
    const nameWords = nameSplit.words
    const titleWords = titleSplit.words

    const vw = window.innerWidth
    const vh = window.innerHeight

    // Measure the name's text at rest, before any word is moved: the element's origin, and the text's offset and size from it.
    gsap.set(name, {x: 0, y: 0, scale: 1, transformOrigin: '0 0'})
    const element = name.getBoundingClientRect()
    const text = textBox(name)
    const dx = text.left - element.left
    const dy = text.top - element.top
    const tw = text.width
    const th = text.height

    // Where the name's text sits, with its centre on (cx, cy) at a given scale. The transform keeps the top-left as the origin.
    const place = (scale: number, cx: number, cy: number) => ({
      x: cx - element.left - scale * (dx + tw / 2),
      y: cy - element.top - scale * (dy + th / 2),
      scale,
    })

    // Start: the name at half its grown size, centred on the screen.
    gsap.set(name, place(START_SCALE, vw / 2, vh / 2))

    // End: the wordmark's text, at the same width, with the same centre. The header settles after the sequence starts,
    // so the wordmark is measured when the move begins, not here.
    const toWordmark = () => {
      const target = wordmarkBox()
      if (!target || !tw) return place(1, vw / 2, vh / 2)
      return place(target.width / tw, target.left + target.width / 2, target.top + target.height / 2)
    }

    gsap.set(titleWords, {yPercent: 110})
    gsap.set(toggle, {autoAlpha: 0})
    gsap.set(buttons, {opacity: 0, y: 12})
    gsap.set(chrome, {autoAlpha: 0})
    gsap.set(footerCopy, {clipPath: 'inset(0% 0% 100% 0%)', yPercent: 40})
    intro.classList.add('is-playing')

    // The home images on screen at rest. They wait under the plate and slide in once the arc has covered it.
    const visible = Array.from(document.querySelectorAll<HTMLElement>('[data-track] [data-slide]')).filter((slide) => {
      const r = slide.getBoundingClientRect()
      return r.right > 0 && r.left < vw && r.bottom > 0 && r.top < vh
    })
    gsap.set(visible, {x: vw})

    arc = createArc(arcWrap, intro, {mode: 'cover'})
    const shape = arc

    buttons.forEach((button) => button.addEventListener('click', onButton))

    scenes = gsap.timeline()
    scenes
      // Scene one: the name reveals small, grows in the centre, and moves to its place at the top left.
      .to(nameSplit.words, {yPercent: 0, duration: 1.1, ease: 'expo.out', stagger: 0.1}, 0.2)
      .to(name, {...place(1, vw / 2, vh / 2), duration: 1, ease: 'slideshow-wipe'}, 1.3)
      .to(name, {
        x: () => toWordmark().x,
        y: () => toWordmark().y,
        scale: () => toWordmark().scale,
        duration: 1.3,
        ease: 'slideshow-wipe',
      }, 2.5)
      // Scene two: the three titles reveal on one line under the mask, each a little after the one before.
      .to(titleWords, {yPercent: 0, duration: 1, ease: 'expo.out', stagger: 0.18}, 3.8)
      // Scene three: the site's header, controls and footer reveal over the plate. The name hands over to the wordmark,
      // and the footer copy comes up under its mask.
      .to(chrome, {autoAlpha: 1, duration: 0.6, ease: 'power2.out'}, 5.0)
      .to(name, {autoAlpha: 0, duration: 0.4, ease: 'power1.out'}, 5.1)
      .to(footerCopy, {clipPath: 'inset(0% 0% 0% 0%)', yPercent: 0, duration: 0.9, ease: 'expo.out'}, 5.6)
      // Scene four: the hold. The music toggle fades in and takes the pointer.
      .to(toggle, {autoAlpha: 1, duration: 0.4, ease: 'power1.out'}, 7.0)
      .to(buttons, {opacity: 1, y: 0, duration: 0.8, ease: 'power2.out', stagger: 0.08}, 7.0)
      .call(() => choice?.classList.add('is-ready'), [], 7.0)

    // The exit, which waits on the hold: the arc sweeps over the plate, the plate is hidden, and the home images slide in.
    exit = gsap.timeline({
      paused: true,
      onComplete: () => {
        ended = true
        hooks.onEnd?.()
      },
    })
    exit
      .to(shape.state, {
        progress: 1,
        duration: 1.3,
        ease: 'slideshow-wipe',
        onUpdate: () => shape.draw(shape.state.progress),
      })
      .call(() => {
        intro.hidden = true
      })
      .to(visible, {x: 0, duration: 1.2, ease: 'expo.out', stagger: 0.07, clearProps: 'transform'})
  }

  document.fonts.ready.then(() => {
    if (!cancelled) play()
  })

  return () => {
    cancelled = true
    scenes?.kill()
    exit?.kill()
    arc?.destroy()
    splits.forEach((split) => split.revert())
    buttons.forEach((button) => button.removeEventListener('click', onButton))
    if (toggle) gsap.set(toggle, {clearProps: 'opacity,visibility'})
    if (chrome.length) gsap.set(chrome, {autoAlpha: 1})
    if (footerCopy.length) gsap.set(footerCopy, {clearProps: 'clipPath,transform'})
    if (!decided) hooks.onRelease?.()
    if (!ended) hooks.onEnd?.()
  }
}
