import {World} from './webgl/world'
import {MediaPlane} from './webgl/media-plane'

function fallbackToHtml(): void {
  document.documentElement.dataset.mode = 'html'
}

/**
 * Starts the WebGL layer. Each [data-webgl-media] element gets a plane placed over it,
 * so the DOM keeps the layout and the copy. Call only in gl render mode.
 */
export function initScene(): void {
  const canvas = document.querySelector<HTMLCanvasElement>('canvas[data-scene]')
  if (!canvas) return

  let world: World
  try {
    world = new World(canvas)
  } catch {
    fallbackToHtml()
    return
  }

  // If the GPU drops the context, stop drawing and show the HTML version.
  world.onContextLoss(() => {
    world.dispose()
    fallbackToHtml()
  })

  document.querySelectorAll<HTMLElement>('[data-webgl-media]').forEach((el) => {
    world.add(new MediaPlane(world, el))
  })
}
