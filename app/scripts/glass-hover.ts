// The directional hover for the desktop glass pills (.glass-button, dock.css). A pill's circle grows from the edge the
// pointer comes in at, and shrinks back toward the edge it leaves by, so the hover reads as the pointer's direction.
//
// Which pills are hot is decided by the control under the pointer, not by the pills' own boxes: opening a menu moves its
// pills (the goo motion), so a pill's box can slide out from under a still pointer. The icon and the label belong to the
// toggle; each item is its own control. Pills take no pointer events (dock.css), so the control is read by hit-testing
// the page, and the menu's root is checked each frame while the pointer is over it. Desktop with a mouse only.

const DESKTOP_HOVER = '(min-width: 900px) and (hover: hover)'

/** Places a pill's circle at the pointer, and sets whether it is grown. */
export function placeGlass(pill: HTMLElement, x: number, y: number, hot: boolean): void {
  const box = pill.getBoundingClientRect()
  pill.style.setProperty('--glass-x', `${x - box.left}px`)
  pill.style.setProperty('--glass-y', `${y - box.top}px`)
  // Wide enough to cover the whole pill from any point on it.
  pill.style.setProperty('--glass-size', `${Math.max(box.width, box.height) * 2.2}px`)
  pill.classList.toggle('is-hot', hot)
}

/** Follows the pointer over one menu's pills. Returns the function that stops it. */
export function mountGlassHover(root: HTMLElement): () => void {
  if (!window.matchMedia(DESKTOP_HOVER).matches) return () => {}
  const pills = Array.from(root.querySelectorAll<HTMLElement>('.glass-button'))
  const toggle = root.querySelector<HTMLElement>('.dock__toggle')
  const inside = new Set<HTMLElement>()
  let pointer: {x: number; y: number} | null = null
  let frame = 0

  // The control a pill belongs to: an item is its own; the icon and the label belong to the toggle.
  const ownerOf = (pill: HTMLElement): Element | null => (pill.classList.contains('dock__item') ? pill : toggle)

  // The toggle or item under the pointer, within this menu. An item only takes the pointer while the menu is open.
  function hitControl(x: number, y: number): Element | null {
    const control = document.elementFromPoint(x, y)?.closest('.dock__toggle, .dock__item') ?? null
    if (!control || !root.contains(control)) return null
    if (control.classList.contains('dock__item') && !root.classList.contains('is-open')) return null
    return control
  }

  // Changes only the pills whose state has changed.
  function scan(x: number, y: number): void {
    const over = hitControl(x, y)
    for (const pill of pills) {
      const now = over !== null && over === ownerOf(pill)
      if (now === inside.has(pill)) continue
      if (now) inside.add(pill)
      else inside.delete(pill)
      placeGlass(pill, x, y, now)
    }
  }

  function tick(): void {
    frame = 0
    if (!pointer) return
    scan(pointer.x, pointer.y)
    frame = requestAnimationFrame(tick)
  }

  function onMove(event: PointerEvent): void {
    pointer = {x: event.clientX, y: event.clientY}
    scan(pointer.x, pointer.y)
    if (!frame) frame = requestAnimationFrame(tick)
  }

  function onLeave(event: PointerEvent): void {
    pointer = null
    cancelAnimationFrame(frame)
    frame = 0
    for (const pill of inside) placeGlass(pill, event.clientX, event.clientY, false)
    inside.clear()
  }

  root.addEventListener('pointermove', onMove)
  root.addEventListener('pointerleave', onLeave)
  return () => {
    cancelAnimationFrame(frame)
    root.removeEventListener('pointermove', onMove)
    root.removeEventListener('pointerleave', onLeave)
  }
}
