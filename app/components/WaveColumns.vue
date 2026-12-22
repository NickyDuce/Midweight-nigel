<script setup lang="ts">
// The work grid. On phones every tile takes part in the scroll wave: as the page scrolls, the wave bends each
// tile in 3D, with the design brief's settings and a phase shift between the columns. Wider screens, and
// reduced motion, show the plain grid with no transforms. A tile is a link, so a tap on a bent tile opens its
// project.
import {nextTick, onBeforeUnmount, onMounted, ref, watch} from 'vue'
import gsap from 'gsap'

interface WaveTile {
  key: string
  slug: string
  title: string
  src: string | null
  playbackId: string | null
  aspect: number
}

const props = defineProps<{tiles: WaveTile[]}>()
const emit = defineEmits<{open: [event: MouseEvent, slug: string]}>()

const grid = ref<HTMLElement | null>(null)

/** A visual that fails to load keeps its grey tile, without a broken-image icon. */
function hideBroken(event: Event): void {
  const img = event.target as HTMLImageElement
  img.style.visibility = 'hidden'
}

// The wave's settings, as in the brief. Offsets are in vw, and the period is counted in tiles.
const P = {
  ampMax: 20, // largest offset (vw)
  sensitivity: 7, // offset per px scrolled
  release: 2, // seconds for the wave to flatten
  idle: 0.2, // seconds without scroll before it flattens
  period: 6, // tiles per period, counted in the brief's square steps
  phase: 0.1, // phase shift between columns (turns)
  speed: 1,
}

const amplitude = {value: 0}
const amplitudeTo = gsap.quickTo(amplitude, 'value', {duration: P.release, ease: 'power4'})

let wave = 0
let lastScroll = 0
let idleTimer: ReturnType<typeof setTimeout> | undefined
let active = false

/** A tile's place on the page, from the layout. A transform does not change these offsets. */
interface Placed {
  el: HTMLElement
  top: number
  height: number
  column: number
}
let placed: Placed[] = []

function measure(): void {
  const el = grid.value
  if (!el) return
  const columns = getComputedStyle(el).gridTemplateColumns.split(' ').length
  placed = Array.from(el.children)
    .filter((child): child is HTMLElement => child instanceof HTMLElement)
    .map((child, index) => ({el: child, top: child.offsetTop, height: child.offsetHeight, column: index % columns}))
}

function draw(): void {
  const el = grid.value
  // Hidden (a project is open) or not measured yet: nothing to bend.
  if (!el || !active || el.offsetWidth === 0) return

  el.style.perspectiveOrigin = `50% ${window.innerHeight / 2 - el.getBoundingClientRect().top}px`

  // The brief's square step: 32vw + 1vw below 768 px, and 16vw + 0.7vw above. One period is `period` steps.
  const stepVw = window.innerWidth < 768 ? 33 : 16.7
  const k = (Math.PI * 2) / (P.period * stepVw * (window.innerWidth / 100))
  const amp = amplitude.value

  for (const tile of placed) {
    const a = wave + tile.column * P.phase * Math.PI * 2
    const zAt = (y: number): number => amp * Math.sin(a + y * k)
    const z = zAt(tile.top + tile.height / 2)
    // The tilt follows the wave's slope across the tile's own height, so each tile bends as one piece.
    const dz = zAt(tile.top + tile.height) - zAt(tile.top)
    const rotationX = (Math.atan2(dz, tile.height) * 180) / Math.PI
    gsap.set(tile.el, {z, rotationX, force3D: true})
  }
}

function tick(): void {
  const delta = window.scrollY - lastScroll
  lastScroll = window.scrollY

  if (Math.abs(delta) > 0.4) {
    const max = (window.innerWidth * P.ampMax) / 100
    amplitudeTo(gsap.utils.clamp(-max, max, delta * P.sensitivity))
    clearTimeout(idleTimer)
    idleTimer = setTimeout(() => amplitudeTo(0), P.idle * 1000)
  }

  wave -= (amplitude.value * P.speed) / 2000
  draw()
}

/** Turns the wave on or off. Off clears the tiles' transforms, so the wide-screen grid is the plain grid. */
function setActive(on: boolean): void {
  if (on === active) return
  active = on
  if (on) {
    measure()
    lastScroll = window.scrollY
    gsap.ticker.add(tick)
  } else {
    gsap.ticker.remove(tick)
    clearTimeout(idleTimer)
    amplitude.value = 0
    for (const tile of placed) gsap.set(tile.el, {clearProps: 'transform'})
    if (grid.value) grid.value.style.perspectiveOrigin = ''
  }
}

// The queries and the observer exist only in the browser: the page is also rendered on the server, where there is no window.
let narrowQuery: MediaQueryList | undefined
let reducedQuery: MediaQueryList | undefined
let resizeObserver: ResizeObserver | undefined
const update = (): void => setActive(!!narrowQuery?.matches && !reducedQuery?.matches)

// A new set of tiles changes the layout, so the offsets are measured again once the grid has rendered.
watch(
  () => props.tiles,
  () => void nextTick(measure),
)

onMounted(() => {
  narrowQuery = window.matchMedia('(max-width: 899px)')
  reducedQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
  narrowQuery.addEventListener('change', update)
  reducedQuery.addEventListener('change', update)
  if (grid.value) {
    // Measured again when the grid changes size, such as when a project opens over it or the window resizes.
    resizeObserver = new ResizeObserver(() => measure())
    resizeObserver.observe(grid.value)
  }
  update()
})

onBeforeUnmount(() => {
  narrowQuery?.removeEventListener('change', update)
  reducedQuery?.removeEventListener('change', update)
  resizeObserver?.disconnect()
  setActive(false)
})
</script>

<template>
  <div ref="grid" class="work-grid">
    <a
      v-for="tile in tiles"
      :key="tile.key"
      class="work-tile"
      :href="`/work/${tile.slug}`"
      :aria-label="tile.title"
      :data-slug="tile.slug"
      :style="{aspectRatio: String(tile.aspect)}"
      @click="emit('open', $event, tile.slug)"
    >
      <LiveVideo v-if="tile.playbackId" class="work-tile-img" :playback-id="tile.playbackId" :title="tile.title" />
      <img v-else-if="tile.src" class="work-tile-img" :src="tile.src" alt="" loading="lazy" decoding="async" @error="hideBroken" />
    </a>
  </div>
</template>

<style scoped>
/* Phones: the grid gives the wave its perspective, and each tile bends about its centre. */
@media (max-width: 899px) {
  .work-grid {
    perspective: 100vw;
    transform-style: preserve-3d;
  }
}
</style>
