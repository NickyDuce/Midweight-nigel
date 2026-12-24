import gsap from 'gsap'
import {CustomEase} from 'gsap/CustomEase'

/*
 * The site's frost: the arc of the Arc Scroll resource (see arc-transition.ts, which the intro uses), in frosted glass.
 * It rises from the bottom to cover the page and lifts away off the top. It is up while a menu is in use and while one
 * page gives way to the next (plugins/page-arc.client.ts). The navigation, Lets Connect and Site Controls stay above it
 * (page-arc.css).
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
  /** Covers the page. Resolves once it is fully covered, or at once if it already is, or with `instant`. */
  cover: (instant?: boolean) => Promise<void>
  /** Takes the glass away, after `delay` seconds. Calling it again while it is already going changes nothing. */
  uncover: (options?: {delay?: number; instant?: boolean; done?: () => void}) => void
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

  const html = document.documentElement
  const state = {fill: 0}
  // The side of the screen the glass hangs from: it rises from the bottom, and once it has covered, leaves off the top.
  // Turned back part way, it retreats the way it came, so it never jumps.
  let fromTop = false
  let target: 0 | 1 = 0
  let tween: gsap.core.Tween | null = null
  let covering: Promise<void> = Promise.resolve()
  let settle: (() => void) | null = null

  // `fill` is how much of the screen the glass holds.
  function draw() {
    const w = window.innerWidth
    const h = window.innerHeight
    const bow = Math.min(CURVE * w, h * 0.25) * Math.sin(state.fill * Math.PI)
    const edge = fromTop ? h * state.fill : h * (1 - state.fill)
    const control = fromTop ? edge + bow * 2 : edge - bow * 2
    const curve = `M0 ${edge.toFixed(1)}Q${w / 2} ${control.toFixed(1)} ${w} ${edge.toFixed(1)}`
    const side = fromTop ? 0 : h
    glass.style.clipPath = `path('${curve}L${w} ${side}L0 ${side}Z')`
    // The glass thickens as it takes the screen, so whatever changes behind it is soft.
    layer.style.setProperty('--frost', (0.16 + 0.3 * state.fill ** 3).toFixed(3))
    glow.setAttribute('d', curve)
    line.setAttribute('d', curve)
    svg.style.opacity = String(Math.min(1, Math.sin(state.fill * Math.PI) * 4))
    html.classList.toggle('is-frosted', state.fill > 0)
  }

  const resolve = () => {
    settle?.()
    settle = null
  }

  function cover(instant = false): Promise<void> {
    if (target === 1) {
      if (instant) tween?.progress(1)
      return covering
    }
    target = 1
    tween?.kill()
    if (state.fill <= 0.001) fromTop = false
    covering = new Promise<void>((done) => {
      settle = done
    })
    const promise = covering
    tween = gsap.to(state, {
      fill: 1,
      duration: instant ? 0 : COVER * Math.max(0.4, 1 - state.fill),
      ease: EASE,
      onUpdate: draw,
      onComplete: () => {
        draw()
        resolve()
      },
    })
    return promise
  }

  function uncover({delay = 0, instant = false, done}: {delay?: number; instant?: boolean; done?: () => void} = {}) {
    if (target === 0) {
      if (state.fill === 0) done?.()
      return
    }
    target = 0
    tween?.kill()
    resolve()
    if (state.fill >= 0.999) fromTop = true
    tween = gsap.to(state, {
      fill: 0,
      delay: instant ? 0 : delay,
      duration: instant ? 0 : REVEAL * Math.max(0.4, state.fill),
      ease: EASE,
      onUpdate: draw,
      onComplete: () => {
        draw()
        done?.()
      },
    })
  }

  window.addEventListener('resize', () => {
    if (state.fill > 0) draw()
  })

  return {cover, uncover}
}
