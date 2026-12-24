import gsap from 'gsap'
import {CustomEase} from 'gsap/CustomEase'

/*
 * The page transition: the arc of the Arc Scroll resource (see arc-transition.ts, which the intro uses), in frosted
 * glass. It rises from the bottom over the page you are leaving, holds while the next page takes its place behind the
 * glass, and lifts away off the top. The navigation, Lets Connect and Site Controls stay above it (page-arc.css).
 *
 * backdrop-filter cannot follow an SVG shape, so the glass is a full-screen layer clipped to the arc's outline, and the
 * SVG draws only the light along the arc's edge.
 */

gsap.registerPlugin(CustomEase)

const CURVE = 0.12 // how far the middle of the edge runs ahead of the sides, as a share of the screen's width
const COVER = 0.75 // seconds to cover the page
const REVEAL = 0.9 // seconds to lift away
const EASE = 'pageArc'
CustomEase.create(EASE, '0.625, 0.05, 0, 1')

const NS = 'http://www.w3.org/2000/svg'

export interface FrostArc {
  /** Covers the page. Resolves once it is fully covered, or at once when motion is reduced. */
  cover: () => Promise<void>
  /** Lifts the glass off the top. Does nothing if the page is not covered. */
  reveal: () => void
}

export function createFrostArc(): FrostArc {
  const layer = document.createElement('div')
  layer.className = 'page-arc'
  layer.setAttribute('aria-hidden', 'true')
  const glass = document.createElement('div')
  glass.className = 'page-arc__glass'
  const svg = document.createElementNS(NS, 'svg')
  svg.setAttribute('class', 'page-arc__edge')
  // A soft glow along the edge, and a fine line on it: the lip of the pane.
  const glow = document.createElementNS(NS, 'path')
  glow.setAttribute('class', 'page-arc__glow')
  const line = document.createElementNS(NS, 'path')
  svg.append(glow, line)
  layer.append(glass, svg)
  document.body.appendChild(layer)

  const state = {fill: 0}
  let lifting = false
  let tween: gsap.core.Tween | null = null
  let covering: Promise<void> | null = null
  let done: (() => void) | null = null

  // `fill` is how much of the screen the glass holds: it rises from the bottom going on, and leaves off the top.
  function draw() {
    const w = window.innerWidth
    const h = window.innerHeight
    const bow = Math.min(CURVE * w, h * 0.25) * Math.sin(state.fill * Math.PI)
    const edge = lifting ? h * state.fill : h * (1 - state.fill)
    const control = lifting ? edge + bow * 2 : edge - bow * 2
    const curve = `M0 ${edge.toFixed(1)}Q${w / 2} ${control.toFixed(1)} ${w} ${edge.toFixed(1)}`
    const side = lifting ? 0 : h
    glass.style.clipPath = `path('${curve}L${w} ${side}L0 ${side}Z')`
    // The glass thickens as it takes the screen, so the change of page behind it is soft.
    layer.style.setProperty('--frost', (0.16 + 0.3 * state.fill ** 3).toFixed(3))
    glow.setAttribute('d', curve)
    line.setAttribute('d', curve)
    svg.style.opacity = String(Math.min(1, Math.sin(state.fill * Math.PI) * 4))
  }

  const settle = () => {
    done?.()
    done = null
  }

  function cover(): Promise<void> {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return Promise.resolve()
    // A second click while the glass is rising goes along with the first.
    if (covering) return covering
    tween?.kill()
    // Caught on its way out, the glass starts again from the bottom.
    if (lifting) state.fill = 0
    lifting = false
    draw()
    document.documentElement.classList.add('is-arcing')
    covering = new Promise<void>((resolve) => {
      done = resolve
      tween = gsap.to(state, {fill: 1, duration: COVER, ease: EASE, onUpdate: draw, onComplete: settle})
    })
    return covering
  }

  function reveal() {
    if (!covering) return
    covering = null
    tween?.kill()
    settle()
    lifting = true
    // Lifting from part way up (a navigation that was called off) keeps the covered share it had reached.
    tween = gsap.to(state, {
      fill: 0,
      duration: REVEAL * Math.max(0.4, state.fill),
      ease: EASE,
      onStart: draw,
      onUpdate: draw,
      onComplete: () => {
        lifting = false
        document.documentElement.classList.remove('is-arcing')
      },
    })
  }

  window.addEventListener('resize', () => {
    if (document.documentElement.classList.contains('is-arcing')) draw()
  })

  return {cover, reveal}
}
