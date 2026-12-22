import * as THREE from 'three'

/** A box in canvas space. The origin is the canvas centre and y points up. */
export interface Box {
  x: number
  y: number
  width: number
  height: number
  /** Distance from the viewport centre to the element's centre, as a fraction of viewport height. */
  offset: number
}

export interface FrameState {
  /** Seconds since the previous frame, capped at 0.1. */
  dt: number
  /** Page scroll speed in CSS pixels per second. Positive when scrolling down. */
  velocity: number
}

export interface WorldItem {
  update(frame: FrameState): void
  dispose(): void
}

/**
 * One WebGL canvas drawn in CSS pixels, so a plane can sit exactly over a DOM element.
 * The render loop runs only while the canvas is on screen.
 */
export class World {
  readonly scene = new THREE.Scene()
  readonly camera: THREE.OrthographicCamera
  private readonly canvas: HTMLCanvasElement
  private readonly renderer: THREE.WebGLRenderer
  private readonly items = new Set<WorldItem>()
  private readonly resizeObserver: ResizeObserver
  private readonly viewObserver: IntersectionObserver
  private width = 1
  private height = 1
  private inView = false
  private running = false
  private lastTime = 0
  private lastScrollY = 0
  private onLost: (() => void) | null = null

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    // Throws when WebGL is unavailable. The caller falls back to HTML.
    this.renderer = new THREE.WebGLRenderer({canvas, alpha: true, antialias: true})
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))

    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100)
    this.camera.position.z = 10
    this.resize()

    this.resizeObserver = new ResizeObserver(() => this.resize())
    this.resizeObserver.observe(canvas)

    this.viewObserver = new IntersectionObserver(([entry]) => {
      this.inView = entry.isIntersecting
      this.syncLoop()
    })
    this.viewObserver.observe(canvas)

    canvas.addEventListener('webglcontextlost', this.handleContextLost)
  }

  add(item: WorldItem): void {
    this.items.add(item)
  }

  remove(item: WorldItem): void {
    this.items.delete(item)
    item.dispose()
  }

  /** Measures a DOM element in canvas space, so a plane can be placed over it. */
  measure(el: Element): Box {
    const canvasRect = this.canvas.getBoundingClientRect()
    const r = el.getBoundingClientRect()
    const left = r.left - canvasRect.left
    const top = r.top - canvasRect.top
    return {
      x: left + r.width / 2 - this.width / 2,
      y: this.height / 2 - (top + r.height / 2),
      width: r.width,
      height: r.height,
      offset: (r.top + r.height / 2 - window.innerHeight / 2) / window.innerHeight,
    }
  }

  onContextLoss(handler: () => void): void {
    this.onLost = handler
  }

  dispose(): void {
    this.running = false
    this.renderer.setAnimationLoop(null)
    this.resizeObserver.disconnect()
    this.viewObserver.disconnect()
    this.canvas.removeEventListener('webglcontextlost', this.handleContextLost)
    for (const item of this.items) item.dispose()
    this.items.clear()
    this.renderer.dispose()
  }

  private resize(): void {
    this.width = this.canvas.clientWidth || 1
    this.height = this.canvas.clientHeight || 1
    this.renderer.setSize(this.width, this.height, false)
    this.camera.left = -this.width / 2
    this.camera.right = this.width / 2
    this.camera.top = this.height / 2
    this.camera.bottom = -this.height / 2
    this.camera.updateProjectionMatrix()
  }

  private syncLoop(): void {
    if (this.inView && !this.running) {
      this.running = true
      this.lastTime = performance.now()
      this.lastScrollY = window.scrollY
      this.renderer.setAnimationLoop(this.frame)
    } else if (!this.inView && this.running) {
      this.running = false
      this.renderer.setAnimationLoop(null)
    }
  }

  private readonly frame = (now: number): void => {
    const dt = Math.min(Math.max((now - this.lastTime) / 1000, 0), 0.1)
    this.lastTime = now
    const scrollY = window.scrollY
    const velocity = dt > 0 ? (scrollY - this.lastScrollY) / dt : 0
    this.lastScrollY = scrollY
    const state: FrameState = {dt, velocity}
    for (const item of this.items) item.update(state)
    this.renderer.render(this.scene, this.camera)
  }

  private readonly handleContextLost = (event: Event): void => {
    event.preventDefault()
    this.onLost?.()
  }
}
