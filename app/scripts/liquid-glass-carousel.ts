import gsap from 'gsap'
import type * as Three from 'three'

/*
 * The Liquid Glass Carousel (Osmo Supply), which shows a Journal post's pictures and videos (LiquidCarousel.vue). The
 * lens shader and the scroll model are adapted from Yousuf Soomro's liquid glass carousel, under the MIT licence:
 * https://github.com/Yousuf-developer/liquid-glass-carousel
 *
 * The row is drawn on a canvas and seen through one oval lens. What differs from the resource:
 * - the canvas is clear, so the pop-up's frost shows behind the row, and colours are written out as sRGB;
 * - an item can be a video, drawn from its poster until it plays;
 * - each item is as tall as the canvas allows without passing a set share of its width, so a wide video does not
 *   shrink the portraits beside it; any wheel moves the row, and a single item sits still;
 * - a click on empty canvas reports back, so the pop-up can close.
 */

type THREE = typeof Three

// Oval size. The lens keeps the same share of the width whatever the canvas's shape.
const lensWidth = 1
const lensHeight = 0.6
const lensRotation = 90 // degrees
const lensHeightNarrow = 0.7 // below 768px

const lensColor = '#009dff' // the ring and its aura
const lensGlow = 4 // brightness of the ring, the outline and the centre, 0 to 17
const lensRing = 1
const lensRingRadius = 0.49
const lensRingWidth = 0.01
const lensRimLine = 1
const lensNova = 0.1
const lensDispersion = 11 // how far red and blue split near the edge
const lensRimWave = 0.3
const lensZoom = 0.4
const lensShimmer = true

const lensNovaSize = 12
const lensShimmerFreq = 12
const lensShimmerSpeed = 3.5
const lensShimmerDepth = 0.12
const lensRimStart = 0.578
const lensRimFreq1 = 2
const lensRimFreq2 = 1
const lensRimLinePos = 0.488
const lensRimLineWidth = 0.003
const lensSamples = 16

const panelHeight = 0.8 // 1 is the full height of the canvas
const panelGap = 40 // px between images
const textureDetail = 1.5
const panelWidthMax = 0.78
const narrowBreakpoint = 768

const repeats = 4
const ease = 0.09
const wheelSpeed = 1.4
const dragSpeed = 1.6
const touchSpeed = 1
const touchEase = 0.22
const friction = 0.865
const snapIdle = 120
const snapEase = 0.05
const shrinkMax = 60
const shrinkAttack = 0.25
const shrinkDecay = 0.06
const clickSlop = 6
const touchClickSlop = 12
const flickIdle = 90

const vertexShader = `
  varying vec2 vUv;
  void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`

const fragmentShader = `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uTex;
  uniform vec2  uCenter;
  uniform float uSizeX;
  uniform float uSizeY;
  uniform float uAspect;
  uniform float uZoom;
  uniform float uDispersion;
  uniform float uGlow;
  uniform float uWhiteGlow;
  uniform float uNovaSize;
  uniform float uBlueRing;
  uniform float uRingRadius;
  uniform float uRingWidth;
  uniform float uShimmer;
  uniform float uShimmerFreq;
  uniform float uShimmerSpeed;
  uniform float uShimmerDepth;
  uniform float uTime;
  uniform float uRimStart;
  uniform float uRimTangential;
  uniform float uRimFreq1;
  uniform float uRimFreq2;
  uniform vec3  uBlueColor;
  uniform float uRimLine;
  uniform float uRimLinePos;
  uniform float uRimLineWidth;
  uniform float uRotation;
  uniform vec3  uBack;
  uniform int   uSamples;

  const int MAX_SAMPLES = 16;

  vec3 toSRGB(vec3 c) {
    return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
  }

  // A premultiplied sample whose three channels may cover different amounts, written out over the frost behind.
  vec4 finish(vec3 col, vec3 cover, float dim) {
    float a = max(cover.r, max(cover.g, cover.b));
    vec3 rgb = toSRGB(col / max(cover, vec3(0.0001))) * dim;
    return vec4(rgb * cover + (vec3(a) - cover) * uBack, a);
  }

  vec4 discLens(out float outA) {
    vec2 p = vUv - uCenter;
    p.x *= uAspect;
    float ca = cos(uRotation), sa = sin(uRotation);
    p = mat2(ca, -sa, sa, ca) * p;
    float dist = length(p / vec2(uSizeX, uSizeY));
    outA = 0.0;
    if (dist > 1.0) return vec4(0.0);

    float nd = clamp(dist, 0.0, 1.0);
    vec2  offset = vUv - uCenter;
    vec2  radialDir = normalize(offset + 1e-6);
    vec2  tangentDir = vec2(-radialDir.y, radialDir.x);
    float angle = atan(p.y, p.x);

    float pull = uZoom * 0.30 * (nd * nd);
    float rimStrength = smoothstep(uRimStart, 1.0, nd);
    float fluidWave = sin(angle * uRimFreq1) * 0.55 + sin(angle * uRimFreq2) * 0.25;
    float rScreen = (uSizeX + uSizeY) * 0.5;
    vec2  rimOff = tangentDir * fluidWave * rimStrength * min(rScreen, 1.5) * uRimTangential * 0.35;

    vec2 baseUV = uCenter + offset * (1.0 - pull) + rimOff;

    float rimMask = smoothstep(0.55, 1.0, nd);
    vec2  dispDir = offset * uDispersion * 0.004 * rimMask;
    int N = uSamples;
    if (N < 2) N = 2;
    if (N > MAX_SAMPLES) N = MAX_SAMPLES;
    vec3 col = vec3(0.0);
    vec3 cover = vec3(0.0);
    vec3 caW = vec3(0.0);
    for (int i = 0; i < MAX_SAMPLES; i++) {
      if (i >= N) break;
      float t = float(i) / float(N - 1);
      vec4 s = texture2D(uTex, baseUV + dispDir * (t - 0.5));
      vec3 w = vec3(
        exp(-pow((t - 0.00) / 0.38, 2.0)),
        exp(-pow((t - 0.50) / 0.38, 2.0)),
        exp(-pow((t - 1.00) / 0.38, 2.0))
      );
      col += s.rgb * w;
      cover += s.a * w;
      caW += w;
    }
    col /= max(caW, vec3(0.001));
    cover /= max(caW, vec3(0.001));
    vec4 glass = finish(col, cover, mix(0.95, 1.0, smoothstep(0.0, 0.38, nd)));

    float r2 = nd * nd * 0.25;
    float gs = max(uNovaSize * uGlow * 0.003, 0.004);
    float nova = exp(-r2 / gs) + exp(-r2 / (gs * 7.0)) * 0.18;
    nova *= uWhiteGlow * (uGlow / 17.0) * 1.15;
    glass.rgb += vec3(nova) * glass.a;

    float dC = nd * 0.5;
    float tR = clamp(uRingRadius, 0.1, 0.49);
    float rW = max(uRingWidth, 0.003);
    float ring = exp(-pow((dC - tR) / rW, 2.0));
    ring *= uBlueRing * (uGlow / 17.0) * 1.8;
    if (uShimmer > 0.5) ring *= sin(angle * uShimmerFreq + uTime * uShimmerSpeed) * uShimmerDepth + (1.0 - uShimmerDepth);
    float ringAura = exp(-pow((dC - tR) / (rW * 6.0), 2.0)) * 0.28 * uBlueRing * (uGlow / 17.0);
    // The light dies away before the canvas's top and bottom, so its box never shows against the frost.
    glass.rgb += uBlueColor * (ring + ringAura) * smoothstep(0.0, 0.1, vUv.y) * smoothstep(1.0, 0.9, vUv.y);
    glass.rgb += vec3(exp(-pow((dC - uRimLinePos) / max(uRimLineWidth, 0.0001), 2.0)) * uRimLine) * glass.a;

    outA = smoothstep(1.0, 0.93, dist);
    return glass;
  }

  void main(){
    vec4 base = texture2D(uTex, vUv);
    vec4 outc = finish(base.rgb, vec3(base.a), 1.0);
    float a = 0.0;
    vec4 c = discLens(a);
    gl_FragColor = mix(outc, c, a);
  }
`

export interface GlassCarousel {
  /** Moves the row on by one image (1) or back (-1). */
  step: (direction: number) => void
  destroy: () => void
}

interface Source {
  tex: Three.Texture | null
  aspect: number
  media: HTMLImageElement | HTMLVideoElement
  off?: () => void
}

export function createGlassCarousel(three: THREE, wrapper: HTMLElement, onBlank: () => void): GlassCarousel | null {
  const THREE = three
  const el = wrapper.querySelector<HTMLCanvasElement>('[data-glass-carousel-canvas]')
  const items = Array.from(wrapper.querySelectorAll<HTMLElement>('[data-glass-carousel-item]'))
  if (!el || !items.length) return null

  const counterEl = wrapper.querySelector<HTMLElement>('[data-glass-carousel-counter]')
  const total = items.length
  const single = total === 1
  let W = Math.max(1, el.clientWidth)
  let H = Math.max(1, el.clientHeight)
  let narrow = W < narrowBreakpoint
  let panelMax = 0
  let gone = false

  let renderer: Three.WebGLRenderer
  try {
    renderer = new THREE.WebGLRenderer({antialias: true, alpha: true, canvas: el})
  } catch {
    return null // no webgl, the list stays as it is
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  renderer.setSize(W, H, false)
  renderer.setClearColor(0x000000, 0)

  const scene = new THREE.Scene()
  const camera = new THREE.OrthographicCamera(-W / 2, W / 2, H / 2, -H / 2, -100, 100)
  camera.position.z = 10
  const maxAnisotropy = renderer.capabilities.getMaxAnisotropy()

  const sources: Source[] = items.map((item) => {
    const media = item.querySelector<HTMLImageElement | HTMLVideoElement>('[data-glass-carousel-image]')!
    return {tex: null, aspect: Number(media.dataset.aspect) || 1, media}
  })

  const loader = new THREE.TextureLoader()
  loader.setCrossOrigin('anonymous')

  let userInteracted = false
  let scroll = 0
  let target = 0

  function fitToPanel(image: HTMLImageElement): HTMLImageElement | HTMLCanvasElement {
    const cap = Math.round(panelMax * Math.min(window.devicePixelRatio || 1, 2) * textureDetail)
    const height = image.naturalHeight || image.height
    const width = image.naturalWidth || image.width
    if (!height || height <= cap) return image
    const scaled = document.createElement('canvas')
    scaled.width = Math.max(1, Math.round(width * (cap / height)))
    scaled.height = cap
    scaled.getContext('2d')!.drawImage(image, 0, 0, scaled.width, scaled.height)
    return scaled
  }

  // Hands a source its texture and has the row lay itself out for the new shape.
  function adopt(index: number, tex: Three.Texture, aspect: number): void {
    const source = sources[index]!
    source.tex?.dispose()
    source.tex = tex
    source.aspect = aspect
    for (const p of pool) if (p.srcIndex === index) p.bound = false
    const centred = nearestIndex(scroll)
    measurePanel()
    recomputeTotal()
    scroll = target = centerForIndex(userInteracted ? centred : 0)
  }

  function loadStill(index: number, url: string): void {
    loader.load(
      url,
      (tex) => {
        const source = sources[index]!
        if (gone || (source.tex as Three.VideoTexture | null)?.isVideoTexture) return tex.dispose()
        const image = tex.image as HTMLImageElement
        const aspect = image.naturalWidth / image.naturalHeight || source.aspect
        tex.image = fitToPanel(image) as HTMLImageElement
        tex.minFilter = THREE.LinearMipmapLinearFilter
        tex.magFilter = THREE.LinearFilter
        tex.anisotropy = maxAnisotropy
        tex.colorSpace = THREE.SRGBColorSpace
        tex.needsUpdate = true
        adopt(index, tex, aspect)
      },
      undefined,
      () => console.warn('Glass Carousel: image failed to load', url),
    )
  }

  function bindTextures(): void {
    sources.forEach((source, index) => {
      const media = source.media
      if (media instanceof HTMLVideoElement) {
        if (media.poster) loadStill(index, media.poster)
        const play = () => {
          if (gone || !media.videoWidth) return
          const tex = new THREE.VideoTexture(media)
          tex.colorSpace = THREE.SRGBColorSpace
          adopt(index, tex, media.videoWidth / media.videoHeight)
        }
        media.addEventListener('playing', play, {once: true})
        source.off = () => media.removeEventListener('playing', play)
      } else {
        const load = () => loadStill(index, media.currentSrc || media.src)
        if (media.complete && media.naturalWidth) load()
        else {
          media.addEventListener('load', load, {once: true})
          source.off = () => media.removeEventListener('load', load)
        }
      }
    })
  }

  function measurePanel(): void {
    panelMax = H * panelHeight
  }

  const heightOf = (index: number) => Math.min(panelMax, (W * panelWidthMax) / sources[index]!.aspect)
  const slotWidth = (index: number) => sources[index]!.aspect * heightOf(index) + panelGap
  let offsets: number[] = []
  let totalWidth = 0
  function recomputeTotal(): void {
    offsets = []
    let acc = 0
    for (let i = 0; i < sources.length; i++) {
      offsets.push(acc)
      acc += slotWidth(i)
    }
    totalWidth = acc
  }
  const slotCenter = (index: number) => offsets[index]! + slotWidth(index) / 2 - panelGap / 2

  function centerForIndex(index: number): number {
    if (single) return slotCenter(0)
    const loop = Math.floor(index / total)
    const s = ((index % total) + total) % total
    return slotCenter(s) + loop * totalWidth
  }

  function nearestIndex(value: number): number {
    if (!totalWidth || single) return 0
    let best = 0
    let bestDist = Infinity
    for (let i = 0; i < total; i++) {
      const center = slotCenter(i)
      const k = Math.round((value - center) / totalWidth)
      const dist = Math.abs(center + k * totalWidth - value)
      if (dist < bestDist) {
        bestDist = dist
        best = i + k * total
      }
    }
    return best
  }
  const sourceIndex = (value: number) => ((nearestIndex(value) % total) + total) % total

  measurePanel()
  recomputeTotal()
  scroll = target = centerForIndex(0)

  const panelGeometry = new THREE.PlaneGeometry(1, 1)
  const pool: {mesh: Three.Mesh; mat: Three.MeshBasicMaterial; srcIndex: number; bound: boolean}[] = []
  for (let r = 0; r < (single ? 1 : repeats); r++) {
    for (let i = 0; i < total; i++) {
      const mat = new THREE.MeshBasicMaterial({color: 0xbbbbbb, transparent: true})
      const mesh = new THREE.Mesh(panelGeometry, mat)
      mesh.visible = false
      scene.add(mesh)
      pool.push({mesh, mat, srcIndex: i, bound: false})
    }
  }

  let velocity = 0
  let prevScroll = scroll
  let scrollEnergy = 0
  let lastInput = performance.now()
  let snapped = true
  let lastCenter = -1

  const dpr = renderer.getPixelRatio() || 1
  const bufferW = () => Math.max(1, Math.round(W * dpr))
  const bufferH = () => Math.max(1, Math.round(H * dpr))
  const rt = new THREE.WebGLRenderTarget(bufferW(), bufferH())
  const lensScene = new THREE.Scene()
  const lensCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)

  // uSizeY is the oval's reach across (it is turned a quarter), uSizeX its reach up and down.
  const sizeX = () => lensWidth * (W / H)
  const sizeY = () => (narrow ? lensHeightNarrow : lensHeight) * (W / H)
  const lensUniforms = {
    uTex: {value: rt.texture},
    uCenter: {value: new THREE.Vector2(0.5, 0.5)},
    uSizeX: {value: sizeX()},
    uSizeY: {value: sizeY()},
    uRotation: {value: (lensRotation * Math.PI) / 180},
    uAspect: {value: W / H},
    uZoom: {value: lensZoom},
    uDispersion: {value: lensDispersion},
    uGlow: {value: lensGlow},
    uWhiteGlow: {value: lensNova},
    uNovaSize: {value: lensNovaSize},
    uBlueRing: {value: lensRing},
    uRingRadius: {value: lensRingRadius},
    uRingWidth: {value: lensRingWidth},
    uShimmer: {value: lensShimmer ? 1 : 0},
    uShimmerFreq: {value: lensShimmerFreq},
    uShimmerSpeed: {value: lensShimmerSpeed},
    uShimmerDepth: {value: lensShimmerDepth},
    uTime: {value: 0},
    uRimStart: {value: lensRimStart},
    uRimTangential: {value: lensRimWave},
    uRimFreq1: {value: lensRimFreq1},
    uRimFreq2: {value: lensRimFreq2},
    // Read as written, not converted: the shader writes sRGB.
    uBlueColor: {value: new THREE.Color().setStyle(lensColor, THREE.LinearSRGBColorSpace)},
    uBack: {value: new THREE.Color().setStyle('#eeeeee', THREE.LinearSRGBColorSpace)},
    uRimLine: {value: lensRimLine},
    uRimLinePos: {value: lensRimLinePos},
    uRimLineWidth: {value: lensRimLineWidth},
    uSamples: {value: lensSamples},
  }
  const lensMat = new THREE.ShaderMaterial({uniforms: lensUniforms, vertexShader, fragmentShader, transparent: true, blending: THREE.NoBlending})
  const lensQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), lensMat)
  lensScene.add(lensQuad)

  let panelRects: {left: number; right: number; top: number; bottom: number; poolIdx: number; srcIndex: number; centerX: number}[] = []
  let centeredPoolIdx = -1

  function layout(): void {
    panelRects = []
    centeredPoolIdx = -1
    let centeredDist = Infinity
    const half = W / 2
    const buffer = W * panelWidthMax

    pool.forEach((p, poolIdx) => {
      const rep = Math.floor(poolIdx / total)
      const i = p.srcIndex
      const src = sources[i]!

      let x = slotCenter(i) - scroll
      if (!single) {
        x = ((x % totalWidth) + totalWidth) % totalWidth
        x += (rep - Math.floor(repeats / 2)) * totalWidth
        if (x > half + totalWidth) x -= totalWidth * repeats
      }

      if (x < -half - buffer || x > half + buffer) {
        p.mesh.visible = false
        return
      }

      const shrink = 1 - 0.25 * scrollEnergy
      const h = heightOf(i) * shrink
      const w = src.aspect * h

      if (src.tex && !p.bound) {
        p.mat.map = src.tex
        p.mat.color.set(0xffffff)
        p.mat.needsUpdate = true
        p.bound = true
      }

      p.mesh.visible = true
      p.mesh.position.set(x, 0, 0)
      p.mesh.scale.set(w, h, 1)

      const sx = x + W / 2
      const sy = H / 2
      panelRects.push({left: sx - w / 2, right: sx + w / 2, top: sy - h / 2, bottom: sy + h / 2, poolIdx, srcIndex: i, centerX: x})

      if (Math.abs(x) < centeredDist) {
        centeredDist = Math.abs(x)
        centeredPoolIdx = poolIdx
      }
    })
  }

  wrapper.setAttribute('data-glass-carousel-wheel', 'all')

  function rectOf(px: number, py: number) {
    const bounds = el!.getBoundingClientRect()
    const x = px - bounds.left
    const y = py - bounds.top
    return panelRects.find((r) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) ?? null
  }

  let dragging = false
  let dragPointerId: number | null = null
  let dragLastX = 0
  let dragDist = 0
  let dragVel = 0
  let dragMoveT = 0
  let suppressClick = false
  let dragPointerType = 'mouse'
  let lastPointerX = NaN
  let lastPointerY = NaN
  let pointerInside = false
  let lastPointerType = 'mouse'
  let pointerState = ''

  function setPointer(v: string): void {
    if (v === pointerState) return
    pointerState = v
    wrapper.setAttribute('data-glass-carousel-pointer', v)
  }
  const setHover = (on: boolean) => setPointer(dragging ? 'grabbing' : on && !single ? 'grab' : '')

  function onWheel(e: WheelEvent): void {
    e.preventDefault()
    if (single) return
    const sideways = Math.abs(e.deltaX) > Math.abs(e.deltaY)
    userInteracted = true
    target += (sideways ? e.deltaX : e.deltaY) * wheelSpeed
    lastInput = performance.now()
    snapped = false
  }

  function onPointerDown(e: PointerEvent): void {
    suppressClick = false
    if (dragging) return
    if (e.button !== 0 && e.pointerType === 'mouse') return
    dragging = true
    dragPointerId = e.pointerId
    dragPointerType = e.pointerType || 'mouse'
    try {
      el!.setPointerCapture(e.pointerId)
    } catch {}
    dragLastX = lastPointerX = e.clientX
    lastPointerY = e.clientY
    dragDist = 0
    dragVel = 0
    dragMoveT = performance.now()
    setHover(false)
    velocity = 0
    userInteracted = true
    snapped = false
    lastInput = dragMoveT
  }

  function onPointerMove(e: PointerEvent): void {
    if (dragging && e.pointerId === dragPointerId) {
      const sens = dragPointerType === 'mouse' ? dragSpeed : touchSpeed
      const dx = e.clientX - dragLastX
      dragLastX = e.clientX
      dragDist += Math.abs(dx)
      if (!single) target -= dx * sens
      dragVel = dragVel * 0.6 + -dx * sens * 0.4
      dragMoveT = performance.now()
      lastInput = dragMoveT
      snapped = false
    }
    lastPointerX = e.clientX
    lastPointerY = e.clientY
    lastPointerType = e.pointerType || 'mouse'
    pointerInside = true
    if (e.pointerType !== 'mouse') return
    setHover(rectOf(e.clientX, e.clientY) !== null)
  }

  function onPointerUp(e: PointerEvent): void {
    if (!dragging) return
    if (dragPointerId !== null && e.pointerId !== dragPointerId) return
    dragging = false
    if (dragPointerId !== null) {
      try {
        el!.releasePointerCapture(dragPointerId)
      } catch {}
      dragPointerId = null
    }
    velocity = single || performance.now() - dragMoveT > flickIdle ? 0 : dragVel
    dragVel = 0
    lastInput = performance.now()
    snapped = false
    suppressClick = dragDist > (dragPointerType === 'mouse' ? clickSlop : touchClickSlop)
    setHover(dragPointerType === 'mouse' && rectOf(lastPointerX, lastPointerY) !== null)
  }

  function onEnter(e: PointerEvent): void {
    pointerInside = true
    lastPointerType = e.pointerType || 'mouse'
  }
  function onLeave(): void {
    pointerInside = false
    setHover(false)
  }

  function onClick(e: MouseEvent): void {
    if (suppressClick) {
      suppressClick = false
      return
    }
    const hit = rectOf(e.clientX, e.clientY)
    if (!hit) return onBlank()
    if (hit.poolIdx === centeredPoolIdx) return
    userInteracted = true
    velocity = 0
    target = centerForIndex(nearestIndex(scroll + hit.centerX))
    snapped = true
    lastInput = performance.now()
    setHover(false)
  }

  function step(direction: number): void {
    if (single) return
    userInteracted = true
    velocity = 0
    target = centerForIndex(nearestIndex(target) + direction)
    snapped = true
    lastInput = performance.now()
  }

  function showActive(index: number): void {
    if (counterEl) counterEl.textContent = single ? '' : `${String(index + 1).padStart(2, '0')}/${String(total).padStart(2, '0')}`
  }

  el.addEventListener('wheel', onWheel, {passive: false})
  el.addEventListener('pointerdown', onPointerDown)
  el.addEventListener('pointermove', onPointerMove)
  el.addEventListener('pointerup', onPointerUp)
  el.addEventListener('pointercancel', onPointerUp)
  el.addEventListener('pointerenter', onEnter)
  el.addEventListener('pointerleave', onLeave)
  el.addEventListener('click', onClick)

  function tick(): void {
    if (!dragging) {
      target += velocity
      velocity *= friction
      if (Math.abs(velocity) < 0.05) velocity = 0
      if (!snapped && performance.now() - lastInput > snapIdle) {
        target = centerForIndex(nearestIndex(scroll))
        snapped = true
      }
    }

    const follow = dragging && dragPointerType !== 'mouse' ? touchEase : snapped ? snapEase : ease
    scroll += (target - scroll) * follow

    const ci = sourceIndex(scroll)
    if (ci !== lastCenter) {
      lastCenter = ci
      showActive(ci)
    }

    const norm = Math.min(1, Math.abs(scroll - prevScroll) / Math.max(1, shrinkMax))
    prevScroll = scroll
    scrollEnergy += (norm - scrollEnergy) * (norm > scrollEnergy ? shrinkAttack : shrinkDecay)

    layout()
    if (pointerInside && lastPointerType === 'mouse' && Number.isFinite(lastPointerX)) setHover(rectOf(lastPointerX, lastPointerY) !== null)

    lensUniforms.uTime.value = performance.now() * 0.001
    renderer.setRenderTarget(rt)
    renderer.render(scene, camera)
    renderer.setRenderTarget(null)
    renderer.render(lensScene, lensCam)
  }

  function onResize(): void {
    const nextW = el!.clientWidth
    const nextH = el!.clientHeight
    if (!nextW || !nextH || (nextW === W && nextH === H)) return
    const centred = nearestIndex(scroll)
    W = nextW
    H = nextH
    narrow = W < narrowBreakpoint
    renderer.setSize(W, H, false)
    camera.left = -W / 2
    camera.right = W / 2
    camera.top = H / 2
    camera.bottom = -H / 2
    camera.updateProjectionMatrix()
    rt.setSize(bufferW(), bufferH())
    measurePanel()
    recomputeTotal()
    scroll = target = prevScroll = centerForIndex(centred)
    lensUniforms.uAspect.value = W / H
    lensUniforms.uSizeX.value = sizeX()
    lensUniforms.uSizeY.value = sizeY()
  }

  const resizeObserver = new ResizeObserver(onResize)
  resizeObserver.observe(el)

  wrapper.setAttribute('data-glass-carousel', 'canvas')
  bindTextures()
  showActive(0)
  gsap.ticker.add(tick)

  return {
    step,
    destroy() {
      gone = true
      gsap.ticker.remove(tick)
      resizeObserver.disconnect()
      el.removeEventListener('wheel', onWheel)
      el.removeEventListener('pointerdown', onPointerDown)
      el.removeEventListener('pointermove', onPointerMove)
      el.removeEventListener('pointerup', onPointerUp)
      el.removeEventListener('pointercancel', onPointerUp)
      el.removeEventListener('pointerenter', onEnter)
      el.removeEventListener('pointerleave', onLeave)
      el.removeEventListener('click', onClick)
      sources.forEach((s) => {
        s.off?.()
        s.tex?.dispose()
      })
      rt.dispose()
      lensQuad.geometry.dispose()
      lensMat.dispose()
      panelGeometry.dispose()
      pool.forEach((p) => p.mat.dispose())
      renderer.dispose()
      renderer.forceContextLoss()
      wrapper.setAttribute('data-glass-carousel', '')
    },
  }
}
