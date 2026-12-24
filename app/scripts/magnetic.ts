/**
 * Magnetic elements. While the pointer is over an element, the element is pulled toward
 * the pointer, and it springs back when the pointer leaves.
 *
 *   <button data-magnetic-strength="50" data-magnetic-strength-inner="25">
 *     <span data-magnetic-inner-target>+</span>
 *   </button>
 *
 * data-magnetic-strength is the largest pull, in px, for the element. The optional inner
 * target moves with data-magnetic-strength-inner. Only fine pointers get the effect:
 * touch screens have no hover to follow.
 */

import gsap from 'gsap'

const FINE_POINTER = '(hover: hover) and (pointer: fine)'

/**
 * Pull of the pointer on an element, from -strength/2 to +strength/2 on each axis.
 * The element's own current pull is taken out of its box first, so the pull does not
 * feed back into itself while it moves.
 */
function pull(event: MouseEvent, el: HTMLElement, strength: number): {x: number; y: number} {
  const x = Number(gsap.getProperty(el, 'x'))
  const y = Number(gsap.getProperty(el, 'y'))
  const box = el.getBoundingClientRect()
  const left = box.left - x
  const top = box.top - y
  return {
    x: ((event.clientX - left) / el.offsetWidth - 0.5) * strength,
    y: ((event.clientY - top) / el.offsetHeight - 0.5) * strength,
  }
}

/** Sets up the magnets inside scope. Returns the function that removes their listeners. */
export function initMagnetic(scope: ParentNode = document): () => void {
  if (!window.matchMedia(FINE_POINTER).matches) return () => {}
  const listeners = new AbortController()
  const {signal} = listeners

  scope.querySelectorAll<HTMLElement>('[data-magnetic-strength]').forEach((magnet) => {
    const strength = Number(magnet.dataset.magneticStrength) || 25
    const innerStrength = Number(magnet.dataset.magneticStrengthInner) || strength
    const inner = magnet.querySelector<HTMLElement>('[data-magnetic-inner-target]')

    // Stop any spring-back in progress, so the element moves on from where it is.
    magnet.addEventListener('mouseenter', () => {
      gsap.killTweensOf(magnet)
      if (inner) gsap.killTweensOf(inner)
    }, {signal})

    magnet.addEventListener('mousemove', (event) => {
      const outer = pull(event, magnet, strength)
      gsap.to(magnet, {x: outer.x, y: outer.y, duration: 1.6, ease: 'power4.out', overwrite: 'auto'})

      if (inner) {
        const core = pull(event, magnet, innerStrength)
        gsap.to(inner, {x: core.x, y: core.y, duration: 2, ease: 'power4.out', overwrite: 'auto'})
      }
    }, {signal})

    magnet.addEventListener('mouseleave', () => {
      const targets = inner ? [magnet, inner] : [magnet]
      gsap.to(targets, {x: 0, y: 0, duration: 1.6, ease: 'elastic.out(1, 0.3)', overwrite: 'auto'})
    }, {signal})
  })

  return () => listeners.abort()
}
