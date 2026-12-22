/**
 * Label swap: the action label on a home slide (Open, Close) crossfades to its new text.
 */

import gsap from 'gsap'

/** Half of the glyph crossfade, in seconds. The whole swap takes 0.2 s. */
const GLYPH_HALF = 0.1

const swaps = new WeakMap<HTMLElement, gsap.core.Timeline>()

function reducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/**
 * Crossfades the glyph to new text in 0.2 s. A swap that starts during another one takes
 * over from it. Pass instant to set the text at once.
 */
export function swapGlyph(glyph: HTMLElement, text: string, instant = false): void {
  swaps.get(glyph)?.kill()
  swaps.delete(glyph)
  if (instant || reducedMotion()) {
    glyph.textContent = text
    glyph.style.opacity = '1'
    return
  }
  const timeline = gsap
    .timeline()
    .to(glyph, {opacity: 0, duration: GLYPH_HALF, ease: 'power1.in'})
    .call(() => {
      glyph.textContent = text
    })
    .to(glyph, {opacity: 1, duration: GLYPH_HALF, ease: 'power1.out'})
  swaps.set(glyph, timeline)
}
