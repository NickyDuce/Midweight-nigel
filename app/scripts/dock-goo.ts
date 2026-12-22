import gsap from 'gsap'
import {ensureEases} from './gooey-nav'

/*
 * The dock's motion: the core bar's (gooey-nav.ts) turned vertical. Pills are as tall as the bar, they use the same
 * springs, a liquid bridge is drawn every frame, and the circle with the plus leans toward the pointer.
 *
 * The stack keeps its place against the frame's edge. Opening draws the circle `gap` px away from the label, the core's
 * gap between pills when open, so the neck thins across it as the core's does. A menu sits below its label ("down") or
 * above it ("up"). Its items step out from the toggle, then apart, by the geometry's sizes.
 *
 * The bridge joins only pills side by side in the same row: the circle with the label, or with the item in its row.
 * Stacked items never join each other.
 *
 * The desktop menus and the mobile menus share this code and this geometry. The mobile menus draw no neck (bridge off).
 */

/** How a menu is sized, in px. */
export type DockGeometry = {
  /** Pill height, and the circle's width. */
  h: number
  /** From the menu's top to the top of its first item. */
  first: number
  /** From one item's top to the next. */
  step: number
  /** Between the circle and the stack when open: the core bar's --gap at that width. */
  gap: number
  /** The items' left edge, from the label's left edge. */
  inset: number
}

export const DESKTOP_GEOMETRY: DockGeometry = {h: 41, first: 47, step: 44, gap: 16, inset: 0}

const GAP_MAX = 22 // the bridge is gone at this gap, as on the core bar
const PAD_LABEL = 16 // each side of the label's text
const PAD_ITEM = 14 // each side of an item's content
const RADIUS = 110 // px: how far the pull reaches
const STRENGTH = 10 // px: the most the circle leans
const FILLET = (45 * Math.PI) / 180
const S = Math.sin(FILLET)
const C = Math.cos(FILLET)

export type DockGoo = {
  setOpen: (open: boolean) => void
  setRow: (row: number | null) => void
  destroy: () => void
}

export type DockGooOptions = {
  root: HTMLElement
  icon: HTMLElement
  label: HTMLElement
  labelText: HTMLElement
  items: HTMLElement[]
  /** Fixed widths in px. An undefined entry takes the item's content width. */
  widths: Array<number | undefined>
  direction: 'up' | 'down'
  labelPath: SVGPathElement
  itemsPath: SVGPathElement
  geometry: DockGeometry
  /** Draws the neck between the circle and its pills. Off for a menu that keeps the push and the lean but no neck. */
  bridge?: boolean
}

type Pill = {x: number; y: number; w: number}

// The neck between two pills side by side: a filled curve from A's right end to B's left end, with concave fillets.
// Its thickness falls as the gap opens. Touching pills get a flat join instead. Empty when the pills are in different
// rows, or the neck is too thin to see.
function neck(A: Pill, B: Pill, H: number): string {
  if (A.w <= 0 || B.w <= 0) return ''
  if (Math.abs(A.y - B.y) >= H) return '' // not in the same row
  const R = H / 2
  const gap = B.x - (A.x + A.w)
  const rA = Math.min(R, A.w / 2)
  const rB = Math.min(R, B.w / 2)
  const cxA = A.x + A.w - rA
  const cxB = B.x + rB
  if (gap <= 2) {
    // Touching or lightly overlapping: one flat-topped join, so the pair reads as a single pill with the circle at its
    // end. A curved neck would leave a pinch where the two curves meet.
    if (Math.abs(A.y - B.y) >= 0.5) return ''
    return `M${cxA},${A.y}H${cxB}V${A.y + H}H${cxA}Z`
  }
  const T = H * Math.min(1, Math.max(0, 1 - gap / GAP_MAX))
  if (T < 0.5) return ''

  const cyA = A.y + R
  const cyB = B.y + R
  const p1: [number, number] = [cxA + rA * C, cyA - rA * S]
  const q1: [number, number] = [cxA + rA * C, cyA + rA * S]
  const p2: [number, number] = [cxB - rB * C, cyB - rB * S]
  const q2: [number, number] = [cxB - rB * C, cyB + rB * S]
  const midX = (p1[0] + p2[0]) / 2
  const centreY = (cyA + cyB) / 2
  // A quadratic curve passes halfway between its end points and its control point. Solve for the control.
  const topCtrl = 2 * (centreY - T / 2) - (p1[1] + p2[1]) / 2
  const botCtrl = 2 * (centreY + T / 2) - (q1[1] + q2[1]) / 2
  return `M${p1}Q${midX},${topCtrl} ${p2}L${cxB},${cyB}L${q2}Q${midX},${botCtrl} ${q1}L${cxA},${cyA}Z`
}

export function mountDockGoo(o: DockGooOptions): DockGoo {
  ensureEases()
  const OPEN = 'gooeyOpen'
  const SETTLE = 'gooeySettle'
  const {h: H, first, step, gap: OPEN_GAP, inset} = o.geometry
  const bridge = o.bridge !== false
  const R = H / 2
  const ITEM_X = H + inset // the items' left edge within the menu
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches
  const dur = (seconds: number) => (reduce ? 0 : seconds)
  const dir = o.direction === 'down' ? 1 : -1
  const itemTop = (i: number) => dir * (first + step * i)

  const icon = {y: 0} // the circle's row, px: 0 at the toggle, or the row of a hovered item
  const gap = {g: 0} // the open gap between the circle and the stack, px
  const mag = {x: 0, y: 0} // the magnetic lean, px
  const progs = o.items.map(() => ({p: 0})) // each item's unfold: 0 folded, 1 open; a spring may pass 1
  let labelW = 0
  let itemW: number[] = []
  let open = false
  let alive = true
  let pointer: {x: number; y: number} | null = null

  // Widths from the content, read once the fonts are in. The label is as wide as the widest pill in the stack, so
  // the stack's right edge stays square to the frame.
  function layout() {
    const text = o.labelText.getBoundingClientRect().width + 2 * PAD_LABEL
    itemW = o.items.map((el, i) => {
      const fixed = o.widths[i]
      if (fixed !== undefined) return fixed
      const content = el.firstElementChild?.getBoundingClientRect().width ?? 0
      return content + 2 * PAD_ITEM
    })
    labelW = Math.max(text, ...itemW)
    o.root.style.width = `${H + labelW}px`
    o.label.style.width = `${labelW}px`
    o.items.forEach((el, i) => {
      el.style.width = `${itemW[i] ?? 0}px`
    })
    render()
  }

  // The pull on the circle, toward the pointer, while the menu is open and the pointer is near. It reads the circle's
  // row and gap without its own lean, so the lean does not feed back into itself.
  function aim(): {x: number; y: number} {
    if (!open || reduce || !pointer) return {x: 0, y: 0}
    const box = o.root.getBoundingClientRect()
    const cx = box.left - gap.g + R
    const cy = box.top + icon.y + R
    const dx = pointer.x - cx
    const dy = pointer.y - cy
    const d = Math.hypot(dx, dy)
    const k = d < RADIUS ? 1 - d / RADIUS : 0
    return {x: (dx / (d || 1)) * k * STRENGTH, y: (dy / (d || 1)) * k * STRENGTH}
  }

  const pullX = gsap.quickTo(mag, 'x', {duration: 0.45, ease: 'power3.out'})
  const pullY = gsap.quickTo(mag, 'y', {duration: 0.45, ease: 'power3.out'})

  // Draws every pill and bridge from the current values. Runs on every frame, so the lean follows the circle as it moves.
  function render() {
    const t = aim()
    pullX(t.x)
    pullY(t.y)

    const x = -gap.g + mag.x
    const y = icon.y + mag.y
    o.icon.style.transform = `translate3d(${x}px,${y}px,0)`
    o.label.style.transform = `translate3d(${H}px,0,0)`
    const circle: Pill = {x, y, w: H}
    o.labelPath.setAttribute('d', bridge ? neck(circle, {x: H, y: 0, w: labelW}, H) : '')

    let d = ''
    o.items.forEach((el, i) => {
      const p = progs[i]?.p ?? 0
      const top = itemTop(i) * p
      el.style.transform = `translate3d(${ITEM_X}px,${top}px,0)`
      el.style.opacity = String(Math.min(1, Math.max(0, p)))
      if (bridge && p > 0.001) d += neck(circle, {x: ITEM_X, y: top, w: itemW[i] ?? 0}, H)
    })
    o.itemsPath.setAttribute('d', d)
  }

  function setOpen(on: boolean) {
    if (on === open) return
    open = on
    progs.forEach((pr, i) => {
      gsap.to(pr, {
        p: on ? 1 : 0,
        duration: dur(on ? 0.8 : 0.55),
        ease: on ? OPEN : SETTLE,
        delay: dur(on ? i * 0.06 : 0),
        overwrite: 'auto',
      })
    })
    gsap.to(gap, {g: on ? OPEN_GAP : 0, duration: dur(on ? 0.8 : 0.55), ease: on ? OPEN : SETTLE, overwrite: 'auto'})
    if (!on) gsap.to(icon, {y: 0, duration: dur(0.8), ease: OPEN, overwrite: 'auto'})
  }

  // The circle moves to the row of the hovered item, or back to the toggle's row. It springs there, so it may
  // overshoot a little before it settles.
  function setRow(row: number | null) {
    const y = row === null || !open ? 0 : itemTop(row)
    gsap.to(icon, {y, duration: dur(0.8), ease: OPEN, overwrite: 'auto'})
  }

  function onPointer(event: PointerEvent) {
    pointer = {x: event.clientX, y: event.clientY}
  }
  if (fine && !reduce) window.addEventListener('pointermove', onPointer)

  gsap.ticker.add(render)
  layout()
  void document.fonts?.ready.then(() => {
    if (alive) layout()
  })

  return {
    setOpen,
    setRow,
    destroy() {
      alive = false
      gsap.ticker.remove(render)
      window.removeEventListener('pointermove', onPointer)
      gsap.killTweensOf([icon, gap, mag, ...progs])
    },
  }
}
