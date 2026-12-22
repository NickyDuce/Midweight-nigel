/*
 * The arc transition, after the Arc Scroll resource. A shape fills a wrapper with the wrapper's colour. Its edge rises
 * across the section and bows as it goes, so the middle runs ahead of the sides. In cover mode the shape rises from the
 * bottom and covers the section. In reveal mode it starts covering the section and lifts to the top.
 *
 * The resource moves the edge with a scroll trigger. The loader plays once on entry, so the caller moves it instead: it
 * tweens `state.progress` from 0 to 1 on its own timeline, and calls `draw` on each update. The wrapper's colour should
 * match the page the arc reveals.
 */

const VIEW = 100
const NS = 'http://www.w3.org/2000/svg'

export type ArcMode = 'cover' | 'reveal'

export interface ArcOptions {
  mode?: ArcMode
  /** How deep the edge bows, as a percentage of the section's width. The resource's default is 12. */
  curve?: number
}

export interface Arc {
  /** The edge's progress, from 0 (the start of the sweep) to 1 (the end). Tween this from the caller's timeline. */
  state: {progress: number}
  /** Draws the edge at a progress value. Call it from the tween's onUpdate. */
  draw: (progress: number) => void
  destroy: () => void
}

function round(value: number): number {
  return Math.round(value * 100) / 100
}

/** Builds the shape inside the wrapper, and returns the edge's state and the draw that moves it. */
export function createArc(wrapper: HTMLElement, section: HTMLElement, options: ArcOptions = {}): Arc {
  const mode = options.mode ?? 'cover'
  const curve = options.curve ?? 12

  const shape = document.createElementNS(NS, 'svg')
  shape.setAttribute('data-arc-scroll-shape', '')
  shape.setAttribute('viewBox', `0 0 ${VIEW} ${VIEW}`)
  shape.setAttribute('preserveAspectRatio', 'none')
  shape.setAttribute('aria-hidden', 'true')
  const path = document.createElementNS(NS, 'path')
  path.setAttribute('data-arc-scroll-path', '')
  shape.appendChild(path)
  wrapper.appendChild(shape)

  // The bow is a share of the section's width, so it keeps its proportions when the section changes shape.
  let depth = 0
  const measure = () => {
    const rect = section.getBoundingClientRect()
    const aspect = rect.height ? rect.width / rect.height : 1
    depth = curve * aspect
  }

  const draw = (progress: number) => {
    const fill = mode === 'cover' ? progress : 1 - progress
    const bow = depth * Math.sin(fill * Math.PI)
    if (mode === 'cover') {
      const edge = round(VIEW - VIEW * fill)
      const control = round(edge - bow * 2)
      path.setAttribute('d', `M0 ${VIEW} L0 ${edge} Q${VIEW / 2} ${control} ${VIEW} ${edge} L${VIEW} ${VIEW} Z`)
      return
    }
    const edge = round(VIEW * fill)
    const control = round(edge + bow * 2)
    path.setAttribute('d', `M0 0 L0 ${edge} Q${VIEW / 2} ${control} ${VIEW} ${edge} L${VIEW} 0 Z`)
  }

  const state = {progress: 0}
  measure()
  draw(0)

  const onResize = () => {
    measure()
    draw(state.progress)
  }
  window.addEventListener('resize', onResize)

  return {
    state,
    draw,
    destroy: () => {
      window.removeEventListener('resize', onResize)
      shape.remove()
    },
  }
}
