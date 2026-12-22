import * as THREE from 'three'
import type {FrameState, World, WorldItem} from './world'

/** Grid resolution of the plane. More segments give a smoother bend. */
const SEGMENTS = 32
/** Scroll speed, in px/s, at which the bend reaches full strength. */
const FULL_BEND_SPEED = 2500
/** How far the image drifts inside its frame, as a fraction of the viewport offset. */
const PARALLAX = 0.06
/** Zoom past the frame so parallax never shows an edge. */
const ZOOM = 1.08
/** Flat colour shown until an image loads: the intro card's cocoa. */
const DEFAULT_FILL = '#362217'

const vertexShader = /* glsl */ `
  uniform float uBend;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec3 p = position;
    // Arc the plane across its width. The arc follows scroll speed.
    float arc = 1.0 - pow(2.0 * uv.x - 1.0, 2.0);
    p.y -= uBend * arc * 0.08;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`

const fragmentShader = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec2 uCover;
  uniform vec2 uShift;
  uniform float uZoom;
  uniform float uVeil;
  uniform vec3 uVeilColour;
  varying vec2 vUv;

  void main() {
    // Cover-fit the image to the plane, then zoom and shift it for parallax.
    vec2 uv = (vUv - 0.5) * uCover / uZoom + 0.5 + uShift;
    vec4 texel = texture2D(uMap, uv);
    gl_FragColor = vec4(mix(texel.rgb, uVeilColour, uVeil), texel.a);
  }
`

interface Fill {
  texture: THREE.DataTexture
  rgb: [number, number, number]
}

const fills = new Map<string, Fill>()

/** A one-pixel flat colour. Shared, and never disposed. */
function fillFor(hex: string): Fill {
  const valid = /^#?[0-9a-f]{6}$/i.test(hex)
  const key = (valid ? hex.replace('#', '') : DEFAULT_FILL.slice(1)).toLowerCase()
  const cached = fills.get(key)
  if (cached) return cached

  const value = parseInt(key, 16)
  const rgb: [number, number, number] = [(value >> 16) & 255, (value >> 8) & 255, value & 255]
  const texture = new THREE.DataTexture(new Uint8Array([rgb[0], rgb[1], rgb[2], 255]), 1, 1)
  texture.needsUpdate = true
  const fill: Fill = {texture, rgb}
  fills.set(key, fill)
  return fill
}

function imageAspect(texture: THREE.Texture): number {
  const image = texture.image as {width?: number; height?: number} | undefined
  return image?.width && image?.height ? image.width / image.height : 1
}

/** Frame-rate independent smoothing toward a target. A higher lambda reacts faster. */
function ease(dt: number, lambda: number): number {
  return 1 - Math.exp(-lambda * dt)
}

/**
 * A WebGL plane placed exactly over a DOM element. The DOM keeps the layout and the copy.
 * The plane draws the media, with a bend on scroll, parallax inside its frame, and a veil.
 *
 * Markup: <div data-webgl-media data-webgl-src="https://…" data-webgl-fill="#362217">
 * Without data-webgl-src the plane shows its flat fill.
 */
export class MediaPlane implements WorldItem {
  private readonly world: World
  private readonly el: HTMLElement
  private readonly src: string | undefined
  private readonly fill: Fill
  private readonly material: THREE.ShaderMaterial
  private readonly mesh: THREE.Mesh
  private readonly uniforms: Record<string, THREE.IUniform>
  private readonly viewObserver: IntersectionObserver
  private remote: THREE.Texture | null = null
  private pending = false
  private wanted = false
  private visible = false
  private aspect = 1
  private bend = 0
  private shift = 0

  constructor(world: World, el: HTMLElement) {
    this.world = world
    this.el = el
    this.src = el.dataset.webglSrc || undefined
    this.fill = fillFor(el.dataset.webglFill ?? DEFAULT_FILL)

    const [r, g, b] = this.fill.rgb
    this.uniforms = {
      uMap: {value: this.fill.texture},
      uBend: {value: 0},
      uZoom: {value: ZOOM},
      uCover: {value: new THREE.Vector2(1, 1)},
      uShift: {value: new THREE.Vector2(0, 0)},
      uVeil: {value: 0},
      uVeilColour: {value: new THREE.Vector3(r / 255, g / 255, b / 255)},
    }

    this.material = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader,
      fragmentShader,
      transparent: true,
    })
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, SEGMENTS, SEGMENTS), this.material)
    this.mesh.visible = false
    world.scene.add(this.mesh)

    // Planes near the viewport load their image. Planes that leave it free theirs.
    this.viewObserver = new IntersectionObserver(
      ([entry]) => {
        this.visible = entry.isIntersecting
        this.mesh.visible = this.visible
        if (this.visible) this.acquire()
        else this.release()
      },
      {rootMargin: '200px 0px'},
    )
    this.viewObserver.observe(el)
  }

  update({dt, velocity}: FrameState): void {
    if (!this.visible) return
    const box = this.world.measure(this.el)
    if (box.width < 1 || box.height < 1) {
      this.mesh.visible = false
      return
    }
    this.mesh.visible = true

    // Placement is exact, so the plane never drifts from its DOM element.
    this.mesh.position.set(box.x, box.y, 0)
    this.mesh.scale.set(box.width, box.height, 1)

    // Bend and parallax are eased, so they move fluidly without moving the placement.
    const bendTarget = Math.max(-1, Math.min(1, velocity / FULL_BEND_SPEED))
    this.bend += (bendTarget - this.bend) * ease(dt, 6)
    this.uniforms.uBend.value = this.bend

    this.shift += (box.offset * PARALLAX - this.shift) * ease(dt, 8)
    this.uniforms.uShift.value.set(0, this.shift)

    const planeAspect = box.width / box.height
    this.uniforms.uCover.value.set(
      Math.min(1, planeAspect / this.aspect),
      Math.min(1, this.aspect / planeAspect),
    )
  }

  dispose(): void {
    this.viewObserver.disconnect()
    this.wanted = false
    if (this.remote) {
      this.remote.dispose()
      this.remote = null
    }
    this.world.scene.remove(this.mesh)
    this.mesh.geometry.dispose()
    this.material.dispose()
  }

  private acquire(): void {
    this.wanted = true
    if (!this.src || this.pending || this.remote) return
    this.pending = true
    new THREE.TextureLoader().load(
      this.src,
      (texture) => {
        this.pending = false
        // The plane may have left the viewport while the image was loading.
        if (!this.wanted) {
          texture.dispose()
          return
        }
        this.remote = texture
        this.aspect = imageAspect(texture)
        this.uniforms.uMap.value = texture
      },
      undefined,
      () => {
        this.pending = false
      },
    )
  }

  private release(): void {
    this.wanted = false
    if (this.remote) {
      this.remote.dispose()
      this.remote = null
    }
    this.uniforms.uMap.value = this.fill.texture
    this.aspect = 1
  }
}
