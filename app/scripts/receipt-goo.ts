import gsap from 'gsap'

/*
 * Liquid receipt: the enquiry form's receipt leans toward the pointer, and when the pointer comes close to one of its
 * sides a blob is pulled out of that side on a thick neck, as the navigation's circle is (gooey-nav.ts). It springs back
 * when the pointer moves away.
 *
 * The receipt's paper is drawn here as one SVG outline, blob included, so its inner shadow runs round the whole shape.
 * The class is-liquid on the receipt turns off the CSS paper it replaces (contact.css).
 */

const ZONE = 130 // px from the receipt at which the pull starts
const PEAK = 72 // px from the receipt where the pull is strongest
const REACH = 62 // the furthest the blob's tip goes
const BEAD = 34 // radius of the blob's rounded end at full stretch
const DOME = 62 // and while it is still a shallow swelling
const BASE = 76 // half the width of the neck where it leaves the receipt
const LEAN = 5 // the most the receipt moves toward the pointer
const CORNER = 8 // the receipt's corner radius
const STIFFNESS = 260 // the spring: lower damping bounces more
const DAMPING = 17

type Side = 'top' | 'right' | 'bottom' | 'left'
type Spring = {value: number; speed: number; to: number}

const SVG = 'http://www.w3.org/2000/svg'
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const smooth = (t: number) => {
  const c = clamp(t, 0, 1)
  return c * c * (3 - 2 * c)
}

/** Mounts the effect on one receipt. Returns the cleanup. Mouse only: the caller leaves it out for reduced motion. */
export function mountReceiptGoo(receipt: HTMLElement): () => void {
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return () => {}

  const svg = document.createElementNS(SVG, 'svg')
  svg.setAttribute('class', 'step-form__goo')
  svg.setAttribute('aria-hidden', 'true')
  // The same shadow as the CSS one (inset 0 2px 2px 2px, 20% black), made so it follows any outline.
  svg.innerHTML = `
    <filter id="receipt-goo-shadow" x="-10%" y="-10%" width="120%" height="120%" color-interpolation-filters="sRGB">
      <feMorphology in="SourceAlpha" operator="erode" radius="2" />
      <feOffset dy="2" />
      <feGaussianBlur stdDeviation="1" result="inside" />
      <feComposite in="SourceAlpha" in2="inside" operator="out" result="rim" />
      <feFlood flood-color="#000" flood-opacity="0.2" />
      <feComposite in2="rim" operator="in" result="shade" />
      <feMerge><feMergeNode in="SourceGraphic" /><feMergeNode in="shade" /></feMerge>
    </filter>
    <path class="step-form__goo-path" filter="url(#receipt-goo-shadow)"></path>`
  const path = svg.querySelector('path')!
  receipt.prepend(svg)
  receipt.classList.add('is-liquid')

  const spring = (): Spring => ({value: 0, speed: 0, to: 0})
  const tip = spring() // how far the blob reaches out
  const along = spring() // where on the side it leaves from
  const leanX = spring()
  const leanY = spring()
  const springs = [tip, along, leanX, leanY]
  let side: Side = 'left'
  let wanted: {side: Side; along: number; tip: number} = {side: 'left', along: 0, tip: 0}
  let running = false

  function outline() {
    const w = receipt.offsetWidth
    const h = receipt.offsetHeight
    const p = tip.value
    const u = along.value

    // The blob on one side. du runs along that side in the direction the outline is drawn, and v points outward.
    const blob = (s: Side) => {
      if (s !== side || Math.abs(p) < 0.4) return ''
      const at = (du: number, v: number) => {
        if (s === 'top') return `${u + du},${-v}`
        if (s === 'right') return `${w + v},${u + du}`
        if (s === 'bottom') return `${u - du},${h + v}`
        return `${-v},${u - du}`
      }
      // Springing back past flat dents the side for a moment.
      if (p < 0) return `L${at(-BASE, 0)}C${at(-BASE / 2, 0)} ${at(-BASE / 3, p)} ${at(0, p)}C${at(BASE / 3, p)} ${at(BASE / 2, 0)} ${at(BASE, 0)}`

      // A circle on a neck. While the pull is small it is wide and barely shows, a soft dome; as it stretches it
      // tightens into a round end, only a little wider than the thick neck under it.
      const grown = smooth((p - 24) / (REACH - 24))
      const radius = mix(DOME, BEAD, grown)
      // Where the neck meets the circle, as an angle from the tip.
      const join = mix(Math.acos(clamp(1 - p / (2 * radius), -1, 1)), (108 * Math.PI) / 180, grown)
      const sin = Math.sin(join)
      const cos = Math.cos(join)
      const x = radius * sin
      const y = p - radius + radius * cos
      const lead = (BASE - x) * 0.62 // handle along the side
      const tail = y * 0.55 // handle along the circle, so the two run into each other with no corner
      const large = join > Math.PI / 2 ? 1 : 0
      return (
        `L${at(-BASE, 0)}` +
        `C${at(-BASE + lead, 0)} ${at(-x - tail * cos, y - tail * sin)} ${at(-x, y)}` +
        `A${radius},${radius} 0 ${large} 1 ${at(x, y)}` +
        `C${at(x + tail * cos, y - tail * sin)} ${at(BASE - lead, 0)} ${at(BASE, 0)}`
      )
    }

    const r = CORNER
    path.setAttribute(
      'd',
      `M${r},0${blob('top')}L${w - r},0Q${w},0 ${w},${r}${blob('right')}L${w},${h - r}Q${w},${h} ${w - r},${h}` +
        `${blob('bottom')}L${r},${h}Q0,${h} 0,${h - r}${blob('left')}L0,${r}Q0,0 ${r},0Z`,
    )
  }

  function step(_time: number, delta: number) {
    // The blob goes back in before it comes out of another side.
    if (wanted.side !== side && Math.abs(tip.value) < 3) {
      side = wanted.side
      along.value = wanted.along
      along.speed = 0
    }
    tip.to = wanted.side === side ? wanted.tip : 0
    if (wanted.side === side) along.to = wanted.along

    const slices = Math.max(1, Math.ceil(Math.min(delta, 64) / 8))
    const dt = Math.min(delta, 64) / 1000 / slices
    for (let i = 0; i < slices; i++) {
      springs.forEach((s) => {
        s.speed += (STIFFNESS * (s.to - s.value) - DAMPING * s.speed) * dt
        s.value += s.speed * dt
      })
    }

    const settled = wanted.side === side && springs.every((s) => Math.abs(s.to - s.value) < 0.05 && Math.abs(s.speed) < 0.5)
    if (settled) {
      springs.forEach((s) => {
        s.value = s.to
        s.speed = 0
      })
      gsap.ticker.remove(step)
      running = false
    }
    receipt.style.translate = leanX.value || leanY.value ? `${leanX.value}px ${leanY.value}px` : ''
    outline()
  }

  function wake() {
    if (running) return
    running = true
    gsap.ticker.add(step)
  }

  function rest() {
    wanted = {...wanted, side, tip: 0}
    leanX.to = 0
    leanY.to = 0
    wake()
  }

  function onMove(event: PointerEvent) {
    if (event.pointerType !== 'mouse') return

    // Measured without the lean, so the receipt's own movement does not feed back.
    const box = receipt.getBoundingClientRect()
    const x = event.clientX - (box.left - leanX.value)
    const y = event.clientY - (box.top - leanY.value)
    const w = box.width
    const h = box.height
    const out = {left: -x, right: x - w, top: -y, bottom: y - h}
    const distance = Math.hypot(Math.max(out.left, out.right, 0), Math.max(out.top, out.bottom, 0))

    // Over one of the form's controls the pointer is busy, so nothing reaches for it.
    const target = event.target as Element
    if (distance >= ZONE || (!receipt.contains(target) && target.closest('button, input, label, a'))) {
      rest()
      return
    }

    const nearest = (Object.keys(out) as Side[]).reduce((a, b) => (out[b] > out[a] ? b : a))
    const length = nearest === 'left' || nearest === 'right' ? h : w
    const position = nearest === 'left' || nearest === 'right' ? y : x
    const pull = distance === 0 ? 0 : distance <= PEAK ? Math.min(REACH, distance + 10) : REACH * (1 - (distance - PEAK) / (ZONE - PEAK))
    wanted = {side: nearest, along: clamp(position, CORNER + BASE, length - CORNER - BASE), tip: pull}

    const strength = distance === 0 ? 1 : 1 - distance / ZONE
    leanX.to = clamp((x - w / 2) / (w / 2), -1, 1) * LEAN * strength
    leanY.to = clamp((y - h / 2) / (h / 2), -1, 1) * LEAN * strength
    wake()
  }

  const listeners = new AbortController()
  window.addEventListener('pointermove', onMove, {signal: listeners.signal})
  window.addEventListener('blur', rest, {signal: listeners.signal})
  document.documentElement.addEventListener('pointerleave', rest, {signal: listeners.signal})
  const sizes = new ResizeObserver(outline)
  sizes.observe(receipt)
  outline()

  return () => {
    listeners.abort()
    sizes.disconnect()
    gsap.ticker.remove(step)
    svg.remove()
    receipt.classList.remove('is-liquid')
    receipt.style.translate = ''
  }
}
