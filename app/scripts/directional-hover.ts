// The directional hover for a small element (a pill): a circle grows from the edge the pointer enters by and shrinks back
// toward the edge it leaves by. The element's ::before draws the circle, and its CSS sets the look (project.css, about.css).
// This sets where the circle is and whether it is grown, as the pointer enters and leaves. Mouse only: a touch never grows it.

/** Places the element's circle at the pointer, and sets whether it is grown. */
export function setDirectionalHover(el: HTMLElement, event: PointerEvent, hot: boolean): void {
  if (event.pointerType !== 'mouse') return
  const box = el.getBoundingClientRect()
  el.style.setProperty('--hover-x', `${event.clientX - box.left}px`)
  el.style.setProperty('--hover-y', `${event.clientY - box.top}px`)
  // Wide enough to cover the whole element from any point on it.
  el.style.setProperty('--hover-size', `${Math.hypot(box.width, box.height) * 2}px`)
  el.classList.toggle('is-hot', hot)
}
