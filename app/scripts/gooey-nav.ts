import gsap from 'gsap'
import {CustomEase} from 'gsap/CustomEase'

/*
 * Gooey navigation: the site bar on every page. Three states:
 *   rest   : the name pill only
 *   hover  : the name pill and a circle that splits off it
 *   active : the name pill, the links pill, and the circle turned into an X
 *
 * GSAP tweens CSS custom properties on the bar (widths, margins, the icon's rotation, the magnetic offset and the
 * circle's slide under the name). The pills and the labels both read those properties, and the liquid bridge
 * between neighbouring pills is redrawn from the same values on every frame. The springs are sampled into
 * CustomEases. Styles: assets/css/gooey.css. Port of the approved prototype.
 *
 * The bar's own hover area is the whole navigation (bar and drop-down), so the circle stays while the pointer is
 * on the Work list. The drop-down, the veil and the intro copy are driven by home.css, not by this script.
 */

type State = 'rest' | 'hover' | 'active'

const H = 41 // bar height; the circle is this wide
const R = H / 2 // radius of each pill's rounded ends
const GAP_MAX = 22 // at this gap the bridge has gone and the pills are separate
const FILLET = (45 * Math.PI) / 180 // where on each rounded end the bridge leaves the outline

let eased = false

/*
 * Damped spring (stiffness k, damping c, mass 1) stepping from 0 to 1, sampled into a CustomEase. A ratio below 1
 * overshoots (a bounce); a ratio near 1 settles with no rebound.
 */
function spring(id: string, k: number, c: number) {
  const w = Math.sqrt(k)
  const z = c / (2 * Math.sqrt(k))
  const wd = w * Math.sqrt(1 - z * z)
  const at = (t: number) =>
    1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + ((z * w) / wd) * Math.sin(wd * t))
  const end = Math.log(1000) / (z * w) // time until the swing is under 0.1 %
  const n = 60
  let d = 'M0,0'
  let px = 0
  let py = 0
  for (let i = 1; i <= n; i++) {
    const x = i / n
    const y = i === n ? 1 : at(end * x)
    d += ` C${px.toFixed(4)},${py.toFixed(4)} ${x.toFixed(4)},${y.toFixed(4)} ${x.toFixed(4)},${y.toFixed(4)}`
    px = x
    py = y
  }
  CustomEase.create(id, d)
}

// The eases are created once, not on every mount, since the bar remounts on each page change. The dock uses them too
// (dock-goo.ts), so both move on the same springs.
export function ensureEases() {
  if (eased) return
  eased = true
  gsap.registerPlugin(CustomEase)
  spring('gooeyOpen', 320, 22) // about 9 % overshoot: a slight bounce
  spring('gooeySettle', 420, 40) // settles with no rebound: a width cannot go below 0
  spring('gooeySink', 200, 26) // slides in with no overshoot
}

function must<T extends Element>(root: ParentNode, selector: string): T {
  const el = root.querySelector<T>(selector)
  if (!el) throw new Error(`gooey nav: missing ${selector}`)
  return el
}

// The bar is built anew on each page. Through the page transition it stays on screen above the glass, so the state it
// was in is handed to the next one.
let carried: State = 'rest'
const arcing = () => document.documentElement.classList.contains('is-arcing')

/**
 * Mounts the motion on one bar. `root` is the bar; `hoverArea` is the element whose hover and focus count as the
 * pointer being on the navigation. Returns the cleanup, which removes every listener and ticker it added.
 */
export function mountGooeyNav(root: HTMLElement, hoverArea: HTMLElement): () => void {
  ensureEases()

  const items = must<HTMLElement>(root, '.gn__items')
  const nameEl = must<HTMLElement>(root, '.gn__item--name')
  const linksEl = must<HTMLElement>(root, '.gn__item--links')
  const linksInner = must<HTMLElement>(root, '.gn__links')
  const toggle = must<HTMLElement>(root, '.gn__item--toggle')
  const bridgePath = must<SVGPathElement>(root, '.gn__path')

  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches
  const dur = (seconds: number) => (reduce ? 0 : seconds)

  let state: State = 'rest'
  let linksWidth = 0 // measured natural width of the links pill
  let GAP = 16 // space between neighbours when open; read from --gap, which is tighter on narrow screens
  let alive = true
  let closing: ReturnType<typeof gsap.timeline> | null = null
  let usingKeyboard = false // a key other than Escape was the last input

  const off: Array<() => void> = []
  const on = (target: EventTarget, type: string, fn: EventListener, opts?: AddEventListenerOptions) => {
    target.addEventListener(type, fn, opts)
    off.push(() => target.removeEventListener(type, fn, opts))
  }

  const OPEN = 'gooeyOpen'
  const CLOSE = 'gooeySettle'
  const SINK = 'gooeySink'

  // The liquid bridge: between each pair of neighbouring pills, a filled neck joins their rounded ends with concave
  // fillets. Its thickness falls as the gap opens: full height when the pills touch, gone at GAP_MAX.
  function drawBridge() {
    const cs = getComputedStyle(root)
    const num = (name: string) => parseFloat(cs.getPropertyValue(name)) || 0
    const wN = Math.max(0, num('--w-name'))
    const mL = Math.max(0, num('--m-links'))
    const wL = Math.max(0, num('--w-links'))
    const mT = Math.max(0, num('--m-toggle'))
    const wT = Math.max(0, num('--w-toggle'))
    const mx = num('--mx')
    const my = num('--my')
    const sink = num('--sink')

    const pills = [{l: 0, w: wN, dy: 0}]
    if (wL > 0.5) pills.push({l: wN + mL, w: wL, dy: 0})
    if (wT > 0.5) pills.push({l: wN + mL + wL + mT + mx + sink, w: wT, dy: my})

    let d = ''
    const s = Math.sin(FILLET)
    const c = Math.cos(FILLET)
    for (let i = 0; i < pills.length - 1; i++) {
      const A = pills[i]
      const B = pills[i + 1]
      if (!A || !B) continue
      const gap = B.l - (A.l + A.w)
      const T = H * Math.min(1, Math.max(0, 1 - gap / GAP_MAX)) // neck thickness at its middle
      if (gap < 0 || T < 0.5) continue // overlapping pills need no neck: their union is the outline

      const rA = Math.min(R, A.w / 2)
      const rB = Math.min(R, B.w / 2)
      const cxA = A.l + A.w - rA
      const cyA = R + A.dy
      const cxB = B.l + rB
      const cyB = R + B.dy

      const p1: [number, number] = [cxA + rA * c, cyA - rA * s] // top, on A's rounded end
      const q1: [number, number] = [cxA + rA * c, cyA + rA * s] // bottom, on A's rounded end
      const p2: [number, number] = [cxB - rB * c, cyB - rB * s] // top, on B's rounded end
      const q2: [number, number] = [cxB - rB * c, cyB + rB * s] // bottom, on B's rounded end
      const midX = (p1[0] + p2[0]) / 2
      const centreY = (cyA + cyB) / 2
      // A quadratic curve passes halfway between its end points and its control point. Solve for the control.
      const topCtrl = 2 * (centreY - T / 2) - (p1[1] + p2[1]) / 2
      const botCtrl = 2 * (centreY + T / 2) - (q1[1] + q2[1]) / 2

      d += `M${p1}Q${midX},${topCtrl} ${p2}L${cxB},${cyB}L${q2}Q${midX},${botCtrl} ${q1}L${cxA},${cyA}Z`
    }
    bridgePath.setAttribute('d', d)
  }

  // Natural widths of the name and the links, read at max-content so the animated width is ignored.
  function measure() {
    GAP = parseFloat(getComputedStyle(root).getPropertyValue('--gap')) || 16
    nameEl.style.width = 'max-content'
    linksEl.style.width = 'max-content'
    const nameW = nameEl.getBoundingClientRect().width
    linksWidth = linksEl.getBoundingClientRect().width
    nameEl.style.width = ''
    linksEl.style.width = ''
    gsap.set(root, {'--w-name': nameW})
    if (state === 'active') gsap.set(root, {'--w-links': linksWidth})
    root.setAttribute('data-ready', '')
  }

  // The circle slides under the end cap of the name pill, where its outline and the pill's coincide. It fades on
  // the way, so it dissolves into the pill. Its width drops only once it is hidden.
  function hideToggle() {
    closing?.kill()
    closing = gsap.timeline({
      onComplete: () => {
        gsap.set(root, {'--sink': 0, '--dissolve': 1, '--icon-o': 1})
        closing = null
      },
    })
    closing
      .to(root, {'--icon-o': 0, duration: dur(0.18), ease: 'power1.out'}, 0)
      .to(root, {'--sink': -H, '--m-toggle': 0, duration: dur(0.9), ease: SINK}, 0)
      .to(root, {'--dissolve': 0, duration: dur(0.9), ease: 'power1.in'}, 0)
      .to(root, {'--w-toggle': 0, duration: dur(0.25), ease: 'power1.in'}, 0.75)
  }

  // The circle splits off from the pill: its margin and width spring out together.
  function showToggle(on: boolean) {
    if (!on) {
      hideToggle()
      return
    }
    if (closing) {
      // Reopened mid-dissolve: bring the circle back from wherever it has got to.
      closing.kill()
      closing = null
      gsap.to(root, {'--sink': 0, '--dissolve': 1, '--icon-o': 1, duration: dur(0.3), overwrite: 'auto'})
    }
    gsap.to(root, {'--w-toggle': H, '--m-toggle': GAP, duration: dur(0.8), ease: OPEN, overwrite: 'auto'})
  }

  // The links pill grows out of the bridge, and the plus turns into an X.
  function showLinks(on: boolean) {
    gsap.to(root, {
      '--w-links': on ? linksWidth : 0,
      '--m-links': on ? GAP : 0,
      duration: dur(on ? 0.8 : 0.55),
      ease: on ? OPEN : CLOSE,
      overwrite: 'auto',
    })
    // The icon uses the bouncy spring in both directions, so the bounce shows on close too.
    gsap.to(root, {'--rot': on ? 45 : 0, duration: dur(0.8), ease: OPEN, overwrite: 'auto'})
    gsap.to(linksInner, {
      opacity: on ? 1 : 0,
      duration: dur(on ? 0.3 : 0.15),
      delay: on ? dur(0.12) : 0,
      overwrite: 'auto',
    })
  }

  function setState(next: State) {
    if (next === state) return
    const was = state
    state = next
    root.setAttribute('data-state', next)
    toggle.setAttribute('aria-expanded', String(next === 'active'))
    toggle.setAttribute('aria-label', next === 'active' ? 'Close menu' : 'Open menu')

    const wasCircle = was !== 'rest'
    const isCircle = next !== 'rest'
    if (wasCircle !== isCircle) showToggle(isCircle)

    const wasLinks = was === 'active'
    const isLinks = next === 'active'
    if (wasLinks !== isLinks) showLinks(isLinks)
  }

  // Where the bar rests once the links close: hover while the pointer is over the navigation, or while a keyboard
  // user is on it.
  function resting(): State {
    if (!fine) return 'hover' // touch screens have no hover, so the circle stays visible
    const keyboardFocus = usingKeyboard && hoverArea.contains(document.activeElement)
    return hoverArea.matches(':hover') || keyboardFocus ? 'hover' : 'rest'
  }

  if (fine) {
    on(hoverArea, 'pointerenter', (e) => {
      if ((e as PointerEvent).pointerType !== 'touch' && state === 'rest') setState('hover')
    })
    on(hoverArea, 'pointerleave', () => {
      if (state === 'hover') setState('rest')
    })
  }

  on(hoverArea, 'focusin', () => {
    if (state === 'rest') setState('hover')
  })

  on(hoverArea, 'focusout', (e) => {
    if (hoverArea.contains((e as FocusEvent).relatedTarget as Node | null)) return
    if (state === 'hover' && fine && !hoverArea.matches(':hover')) setState('rest')
  })

  on(toggle, 'click', () => {
    if (state === 'active') setState(resting())
    else setState('active')
  })

  // Last input: a key other than Escape means keyboard use; any pointer event clears it. Chrome marks focus as
  // keyboard focus after any keypress, Escape included, so :focus-visible cannot tell the two apart here.
  on(document, 'keydown', (e) => {
    const key = (e as KeyboardEvent).key
    if (key !== 'Escape') usingKeyboard = true
    if (key === 'Escape' && state === 'active') setState(resting())
  })

  on(document, 'pointerdown', (e) => {
    usingKeyboard = false
    if (state === 'active' && !hoverArea.contains(e.target as Node)) setState(resting())
  })

  on(window, 'pointermove', () => {
    usingKeyboard = false
  })

  // Magnetic cursor: near the circle, it leans toward the pointer for as long as the pointer is close.
  if (fine && !reduce) {
    const pullX = gsap.quickTo(root, '--mx', {duration: 0.45, ease: 'power3.out'})
    const pullY = gsap.quickTo(root, '--my', {duration: 0.45, ease: 'power3.out'})
    const RADIUS = 110 // px: how far the pull reaches
    const STRENGTH = 10 // px: the most the circle moves

    on(window, 'pointermove', (e) => {
      if (state === 'rest') {
        pullX(0)
        pullY(0)
        return
      }
      // Centre from layout, not from getBoundingClientRect, so the circle's own offset does not feed back.
      const box = items.getBoundingClientRect()
      const cx = box.left + toggle.offsetLeft + toggle.offsetWidth / 2
      const cy = box.top + toggle.offsetTop + toggle.offsetHeight / 2
      const dx = (e as PointerEvent).clientX - cx
      const dy = (e as PointerEvent).clientY - cy
      const d = Math.hypot(dx, dy)
      const k = d < RADIUS ? 1 - d / RADIUS : 0
      pullX((dx / (d || 1)) * k * STRENGTH)
      pullY((dy / (d || 1)) * k * STRENGTH)
    })

    on(hoverArea, 'pointerleave', () => {
      pullX(0)
      pullY(0)
    })
  }

  // Redraw the bridge on every frame, so it follows the springs and the magnetic offset.
  gsap.ticker.add(drawBridge)
  on(window, 'resize', measure)

  measure()
  if (arcing() && carried !== 'rest') {
    setState(carried)
    gsap.getTweensOf([root, linksInner]).forEach((tween) => tween.progress(1))
    // The pointer may have left while the pages changed, with no pointerleave to say so.
    on(window, 'pointermove', () => {
      if (state === 'hover' && fine && !hoverArea.matches(':hover')) setState('rest')
    })
  }
  if (document.fonts?.ready) {
    void document.fonts.ready.then(() => {
      if (!alive) return
      measure()
      if (!fine) setState('hover')
    })
  } else if (!fine) {
    setState('hover')
  }

  return () => {
    carried = arcing() ? state : 'rest'
    alive = false
    off.forEach((remove) => remove())
    gsap.ticker.remove(drawBridge)
    gsap.killTweensOf([root, linksInner])
    closing?.kill()
  }
}
