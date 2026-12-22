/**
 * Hover state for home tiles. While the pointer is over a tile:
 * - the card (image and caption) lifts by a tenth of its height over 0.35 s, ease-out;
 * - the caption (title and category tag) fades in on a wave: the Osmo Wavy Marquee motion, where each
 *   item rises and falls on a sine curve and the curve flattens as the caption settles.
 *
 * Every visual on a tile (the hero image and each shot, marked data-visual) has its own cursor label.
 * The label follows the pointer with a short glide, kept inside its visual. data-open-plus-status is
 * "active" while the pointer is over a visual and "not-active" once it leaves. A label scales and
 * fades in at once, and fades out 0.4 s after the pointer leaves, so a quick return keeps it. Its text
 * is set by track.ts (Open, Expand or Close).
 *
 * The lift and the caption respond to the whole tile, and the tile has a hover zone around it (see
 * home.css), so a card that lifts away from the pointer does not flicker. The caption fades out as soon
 * as the pointer leaves. An open tile keeps its caption and does not lift; track.ts moves it.
 */

import gsap from 'gsap'

const FINE_POINTER = '(hover: hover) and (pointer: fine)'
const WIDE = '(min-width: 900px)'
/** Share of the tile's height that the card lifts on hover. */
const LIFT = 0.1
/** Time the lift takes, in seconds. */
const LIFT_TIME = 0.35
/** Glide time for a label as it follows the pointer, in seconds. */
const FOLLOW = 0.4
/** Time a label waits after the pointer leaves before it fades out, in seconds. */
const HOVER_OUT_DELAY = 0.4
/** Time for a label to scale and fade in or out, in seconds. */
const FADE = 0.4
/** Scale of a label while it is hidden. */
const HIDDEN_SCALE = 0.6
/** Caption fade in and out, in seconds. */
const CAPTION_IN = 0.4
const CAPTION_OUT = 0.3
/** Wavy Marquee settings: wave height as a share of each item's height, and how far the wave travels during the fade. */
const WAVE_HEIGHT = 0.25
const WAVE_TRAVEL = 0.25

const clamp = (value: number, min: number, max: number): number => Math.min(Math.max(value, min), max)

export function initTileHover(): void {
  if (!window.matchMedia(FINE_POINTER).matches) return
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const wide = window.matchMedia(WIDE)
  const follow = reduce ? 0 : FOLLOW
  const fade = reduce ? 0 : FADE
  const delay = reduce ? 0 : HOVER_OUT_DELAY

  document.querySelectorAll<HTMLElement>('[data-slide]').forEach((slide) => {
    const zoom = slide.querySelector<HTMLElement>('.zoom')
    const media = slide.querySelector<HTMLElement>('.media')
    const caption = slide.querySelector<HTMLElement>('.caption')
    if (!zoom || !media || !caption) return

    gsap.set(caption, {opacity: 0})

    const items = Array.from(caption.querySelectorAll<HTMLElement>('.caption-title, .tag'))
    const isOpen = (): boolean => slide.classList.contains('is-open')
    let wave: gsap.core.Tween | null = null

    const lift = (up: boolean): void => {
      if (reduce || !wide.matches || isOpen()) return
      gsap.to(zoom, {
        y: up ? -LIFT * media.offsetHeight : 0,
        duration: LIFT_TIME,
        ease: 'power2.out',
        overwrite: 'auto',
      })
    }

    const captionIn = (): void => {
      // Below 900 px the caption is always shown by CSS, and an open tile always shows it.
      if (!wide.matches || isOpen()) return
      if (reduce) {
        gsap.set(caption, {opacity: 1})
        return
      }
      wave?.kill()
      // Each item rides a sine wave. Its phase depends on where it sits along the caption, and the
      // wave travels as the caption fades in. The amplitude runs down to zero, so the caption settles flat.
      const length = caption.offsetWidth || 1
      const state = {progress: 0}
      wave = gsap.to(state, {
        progress: 1,
        duration: CAPTION_IN,
        ease: 'power2.out',
        onUpdate: () => {
          const p = state.progress
          for (const item of items) {
            const phase = (item.offsetLeft / length) * Math.PI * 2 + p * Math.PI * 2 * WAVE_TRAVEL
            gsap.set(item, {y: Math.sin(phase) * item.offsetHeight * WAVE_HEIGHT * (1 - p)})
          }
        },
      })
      gsap.to(caption, {opacity: 1, duration: CAPTION_IN, ease: 'power2.out', overwrite: 'auto'})
    }

    const captionOut = (): void => {
      if (!wide.matches || isOpen()) return
      wave?.kill()
      wave = null
      gsap.to(caption, {
        opacity: 0,
        duration: reduce ? 0 : CAPTION_OUT,
        ease: 'power2.in',
        overwrite: 'auto',
        onComplete: () => {
          gsap.set(items, {y: 0})
        },
      })
    }

    // Each visual (the hero image and every shot) gets a label that follows the pointer over it.
    const wireVisual = (visual: HTMLElement): void => {
      const plus = visual.querySelector<HTMLElement>('[data-open-plus]')
      if (!plus) return

      const toX = gsap.quickTo(plus, 'x', {duration: follow, ease: 'power3.out'})
      const toY = gsap.quickTo(plus, 'y', {duration: follow, ease: 'power3.out'})
      gsap.set(plus, {opacity: 0, scale: HIDDEN_SCALE})
      let waiting: gsap.core.Tween | null = null

      const place = (event: PointerEvent, instant: boolean): void => {
        const box = visual.getBoundingClientRect()
        const x = clamp(event.clientX - box.left - plus.offsetWidth / 2, 0, visual.clientWidth - plus.offsetWidth)
        const y = clamp(event.clientY - box.top - plus.offsetHeight / 2, 0, visual.clientHeight - plus.offsetHeight)
        if (instant) {
          // Start the label under the pointer, so it does not glide in from the corner.
          gsap.set(plus, {x, y})
        } else {
          toX(x)
          toY(y)
        }
      }

      const show = (): void => {
        gsap.to(plus, {opacity: 1, scale: 1, duration: fade, ease: 'power3.out', overwrite: 'auto'})
      }

      const hide = (): void => {
        waiting = null
        gsap.to(plus, {opacity: 0, scale: HIDDEN_SCALE, duration: fade, ease: 'power3.out', overwrite: 'auto'})
      }

      visual.addEventListener('pointerenter', (event) => {
        visual.dataset.openPlusStatus = 'active'
        // A return inside the delay cancels the hide, so the label stays.
        waiting?.kill()
        waiting = null
        place(event, true)
        show()
      })

      visual.addEventListener('pointermove', (event) => place(event, false))

      visual.addEventListener('pointerleave', () => {
        visual.dataset.openPlusStatus = 'not-active'
        waiting?.kill()
        waiting = gsap.delayedCall(delay, hide)
      })
    }

    // The lift and the caption follow the whole tile, through its hover zone.
    slide.addEventListener('pointerenter', () => {
      lift(true)
      captionIn()
    })
    slide.addEventListener('pointerleave', () => {
      lift(false)
      captionOut()
    })

    slide.querySelectorAll<HTMLElement>('[data-visual]').forEach(wireVisual)
  })
}
