<script setup lang="ts">
import {computed, onBeforeUnmount, onMounted, ref} from 'vue'
import gsap from 'gsap'

/*
 * The 3D spine, from the effect mwg_effect131, placed where the project's image column sits. A chain of
 * visuals bends in 3D as it scrolls. The chain keeps the effect's seventeen links, so a project with fewer
 * visuals repeats them. Its links hang from one anchor point and roll past a window one visual tall.
 * Wide screens: the wheel and touch, anywhere over the open project, move the chain. Narrow screens: the
 * page scroll moves it, and the window sticks while the chain scrolls past. This uses gsap alone, with no
 * ScrollTrigger: each frame reads where the chain should be.
 *
 * The frame's column is three images, 585, 627 and 585 px tall at 720 px wide. The chain gives each visual
 * the height of its place in that pattern, so the first three visuals match the frame. At rest the middle
 * link is centred in the window, as the frame centres its middle image. Links of unequal height are placed
 * by their running length, which gives the effect's maths when every link is the same height.
 */

type Visual = {key: string; src: string | null; playbackId: string | null; title: string}

interface Link {
  visual: Visual | null
  // The link's height as a fraction of the spine's width, so it scales with the spine on narrow screens.
  ratio: number
}

const props = defineProps<{visuals: Visual[]}>()

// The effect's seventeen links. Their count stays the same whatever the project has.
const LINKS = 17

// The chain's settings, as in the effect.
const P = {
  ampMax: 20, // max amplitude (vw)
  sensitivity: 7, // scroll delta -> amplitude
  release: 2, // seconds to flatten back
  idle: 0.2, // seconds without scroll before releasing
  period: 6, // number of links per sine period
  speed: 1,
  anchor: 0.5, // chain position (0-1) that stays in place
  smoothing: 0.12, // how far the chain eases toward the wheel's target each frame
}

/** The height of a visual by its place in the frame's pattern: 627 px for the middle one, 585 px for the others, at 720 px wide. */
const ratioOf = (place: number): number => (place % 3 === 1 ? 627 / 720 : 585 / 720)

const links = computed<Link[]>(() => {
  const list = props.visuals
  return Array.from({length: LINKS}, (_, i) => {
    const place = list.length ? i % list.length : i
    return {visual: list.length ? (list[place] ?? null) : null, ratio: ratioOf(place)}
  })
})

const pinEl = ref<HTMLElement | null>(null)
const containerEl = ref<HTMLElement | null>(null)
const stageEl = ref<HTMLElement | null>(null)
const columnEl = ref<HTMLElement | null>(null)

// True on wide screens, where the wheel drives the chain. Narrow screens use the page scroll.
const wide = ref(false)

let medias: HTMLElement[] = []
let ampScale = 1
const amplitude = {value: 0}
let amplitudeTo: ReturnType<typeof gsap.quickTo> | null = null
let wave = 0
let lastPos = 0
let interactionTimeout = 0
// The chain's full length, from the last frame.
let flat = 0
// Wide screens: where the wheel has taken the chain, and where the chain is now.
let target = 0
let pos = 0
let touchY: number | null = null
let wideQuery: MediaQueryList | null = null

/** How far the chain can move: its full length less the window it shows through. */
function range(): number {
  const view = containerEl.value?.clientHeight ?? 0
  return Math.max(1, flat - view)
}

/** Draws the chain at a progress from 0 to 1, with the effect's own maths. */
function draw(progress: number): void {
  const first = medias[0]
  const stage = stageEl.value
  const column = columnEl.value
  const pin = pinEl.value
  if (!first || !stage || !column || !pin) return
  const heights = medias.map((el) => el.offsetHeight)
  if (!heights[0]) return
  const gap = parseFloat(getComputedStyle(first).marginBottom) || 0
  // The chain's full length: every link, with a gap between each pair.
  flat = heights.reduce((sum, h) => sum + h, 0) + gap * (LINKS - 1)
  // The mean step, a link and its gap. It sets the sine's period along the chain and the amplitude per link.
  const step = (flat + gap) / LINKS
  // Wide screens fill the spine. Narrow screens are as tall as the chain, so the page scrolls it.
  pin.style.height = wide.value ? '' : `${flat}px`

  // The perspective's vanishing point stays at the viewport centre.
  const originY = window.innerHeight / 2 - stage.getBoundingClientRect().top
  stage.style.perspectiveOrigin = `50% ${originY}px`

  // The phase follows the link's running length, not its contracted Y, which would slide the sine along the chain on release.
  const dPhi = (Math.PI * 2) / Math.max(0.5, P.period)
  const ampFit = step / (2 * Math.sin(dPhi / 2))
  const ampUsed = ampFit * Math.tanh(amplitude.value / ampFit)

  const hinges: {el: HTMLElement; s: number; y: number; z: number; rotationX: number}[] = []
  let y = 0
  // Where the hinge sits along the unbent chain.
  let s = 0
  medias.forEach((el, index) => {
    const length = (heights[index] ?? 0) + (index < LINKS - 1 ? gap : 0)
    const z = Math.sin(wave + (s / step) * dPhi) * ampUsed
    const dz = Math.sin(wave + ((s + length) / step) * dPhi) * ampUsed - z
    const dy = Math.sqrt(Math.max(0, length * length - dz * dz))
    hinges.push({el, s, y, z, rotationX: (Math.atan2(dz, dy) * 180) / Math.PI})
    y += dy
    s += length
  })

  // One anchor point stays in place, interpolated between two links.
  const anchor = P.anchor * (LINKS - 1)
  const i0 = Math.floor(anchor)
  const i1 = Math.min(LINKS - 1, i0 + 1)
  const a = hinges[i0]
  const b = hinges[i1]
  if (!a || !b) return
  const f = anchor - i0
  const currentY = a.y + (b.y - a.y) * f
  const anchorS = a.s + (b.s - a.s) * f
  const shift = anchorS - currentY

  // At rest the frame's middle link is centred in the window, so the first link starts above it.
  const stageH = stage.clientHeight
  const firstHeight = heights[0] ?? 0
  const middleHeight = heights[1] ?? firstHeight
  const rest = stageH / 2 - (firstHeight + gap + middleHeight / 2)
  // The chain runs from that rest to its last link in the window, as the progress goes from 0 to 1.
  const end = -Math.max(0, flat - stageH)
  gsap.set(column, {y: rest + progress * (end - rest)})
  hinges.forEach((hinge) => {
    gsap.set(hinge.el, {y: hinge.y + shift, z: hinge.z, rotationX: hinge.rotationX, force3D: true})
  })
}

/** Where the chain is, from 0 to 1. */
function progressOf(): number {
  return Math.min(1, Math.max(0, pos / range()))
}

function tick(): void {
  if (wide.value) {
    pos += (target - pos) * P.smoothing
    if (Math.abs(target - pos) < 0.05) pos = target
  } else {
    const top = pinEl.value?.getBoundingClientRect().top ?? 0
    pos = gsap.utils.clamp(0, range(), -top)
  }

  const delta = pos - lastPos
  lastPos = pos
  if (Math.abs(delta) > 0.4) {
    const max = (window.innerWidth * P.ampMax) / 100
    amplitudeTo?.(gsap.utils.clamp(-max, max, delta * P.sensitivity * ampScale))
    window.clearTimeout(interactionTimeout)
    interactionTimeout = window.setTimeout(() => amplitudeTo?.(0), P.idle * 1000)
  }

  wave += (amplitude.value * P.speed) / 2000
  draw(progressOf())
}

function onWheel(event: WheelEvent): void {
  if (!wide.value) return
  event.preventDefault()
  const dy = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY
  target = gsap.utils.clamp(0, range(), target + dy)
}

function onTouchStart(event: TouchEvent): void {
  touchY = event.touches[0]?.clientY ?? null
}

function onTouchMove(event: TouchEvent): void {
  const y = event.touches[0]?.clientY
  if (!wide.value || touchY === null || y === undefined) return
  event.preventDefault()
  target = gsap.utils.clamp(0, range(), target + (touchY - y))
  touchY = y
}

function onTouchEnd(): void {
  touchY = null
}

function syncMode(): void {
  wide.value = wideQuery?.matches ?? false
}

/** A visual that fails to load keeps its grey link, without a broken-image icon. */
function hideBroken(event: Event): void {
  const img = event.target as HTMLImageElement
  img.style.visibility = 'hidden'
}

onMounted(() => {
  medias = Array.from(columnEl.value?.querySelectorAll<HTMLElement>('.spine-media') ?? [])
  ampScale = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1
  wideQuery = window.matchMedia('(min-width: 900px)')
  syncMode()
  wideQuery.addEventListener('change', syncMode)
  amplitudeTo = gsap.quickTo(amplitude, 'value', {duration: P.release, ease: 'power4'})
  draw(0)
  gsap.ticker.add(tick)
  window.addEventListener('wheel', onWheel, {passive: false})
  window.addEventListener('touchstart', onTouchStart, {passive: true})
  window.addEventListener('touchmove', onTouchMove, {passive: false})
  window.addEventListener('touchend', onTouchEnd)
})

onBeforeUnmount(() => {
  gsap.ticker.remove(tick)
  wideQuery?.removeEventListener('change', syncMode)
  window.removeEventListener('wheel', onWheel)
  window.removeEventListener('touchstart', onTouchStart)
  window.removeEventListener('touchmove', onTouchMove)
  window.removeEventListener('touchend', onTouchEnd)
  window.clearTimeout(interactionTimeout)
  gsap.killTweensOf(amplitude)
})
</script>

<template>
  <section class="spine" aria-label="Project visuals">
    <div ref="pinEl" class="spine-pin">
      <div ref="containerEl" class="spine-container">
        <div ref="stageEl" class="spine-stage">
          <div ref="columnEl" class="spine-column">
            <div
              v-for="(link, i) in links"
              :key="i"
              class="spine-media"
              :style="{height: `calc(var(--spine-w) * ${link.ratio})`}"
            >
              <LiveVideo
                v-if="link.visual?.playbackId"
                :playback-id="link.visual?.playbackId ?? ''"
                :title="link.visual?.title ?? ''"
              />
              <img v-else-if="link.visual?.src" :src="link.visual.src" alt="" loading="lazy" decoding="async" @error="hideBroken" />
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
