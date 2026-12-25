<script setup lang="ts">
import {onBeforeUnmount, onMounted, ref} from 'vue'
import type {JournalVisual} from '../lib/content'
import {createGlassCarousel, type GlassCarousel} from '../scripts/liquid-glass-carousel'

/*
 * A Journal post's pictures and videos in the Liquid Glass Carousel (scripts/liquid-glass-carousel.ts). The markup is
 * the resource's: a list of items, which the canvas takes over. Videos play muted on a loop. With reduced motion, or
 * without WebGL, the list itself is shown as a row to scroll, and the videos have controls. The same row stands in
 * when the images may not be read across origins: the canvas needs that, and cdn.sanity.io only allows it for the
 * origins listed in the Sanity project (API, then CORS origins).
 */
const props = defineProps<{visuals: JournalVisual[]; title: string}>()
const emit = defineEmits<{blank: []}>()

const root = ref<HTMLElement | null>(null)
const list = ref<HTMLElement | null>(null)
// True once the image host has refused a cross-origin read: the images are then shown as ordinary ones.
const plain = ref(false)
let carousel: GlassCarousel | null = null
const streams: {destroy: () => void}[] = []
let gone = false

// A larger rendering than the grid's, under its own address so it is fetched afresh for use on the canvas.
const large = (src: string): string => `${src.replace(/([?&])w=\d+/, '$1w=1600')}&dpr=1`
const poster = (playbackId: string): string => `https://image.mux.com/${playbackId}/thumbnail.jpg?width=1280`

async function stream(video: HTMLVideoElement): Promise<void> {
  const url = `https://stream.mux.com/${video.dataset.playbackId}.m3u8`
  const {default: Hls} = await import('hls.js')
  if (gone) return
  if (Hls.isSupported()) {
    const hls = new Hls()
    hls.loadSource(url)
    hls.attachMedia(video)
    streams.push(hls)
  } else {
    video.src = url
  }
}

// Whether an image can be used on the canvas, which takes a cross-origin read.
const readable = (src: string): Promise<boolean> =>
  new Promise((done) => {
    const image = new Image()
    image.crossOrigin = 'anonymous'
    image.onload = () => done(true)
    image.onerror = () => done(false)
    image.src = src
  })

onMounted(async () => {
  const wrapper = root.value!
  const videos = Array.from(wrapper.querySelectorAll('video'))
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const first = props.visuals.find((visual) => visual.kind === 'image')
  if (first?.kind === 'image' && !(await readable(large(first.image.src)))) {
    plain.value = true
    console.warn(`Journal: ${new URL(first.image.src).host} refused a cross-origin read from ${location.origin}. Add that origin under API > CORS origins in Sanity to get the glass carousel.`)
  }
  if (gone) return
  if (!still && !plain.value) {
    const three = await import('three')
    if (gone) return
    carousel = createGlassCarousel(three, wrapper, () => emit('blank'))
  }
  for (const video of videos) {
    video.muted = true
    video.controls = still
    await stream(video)
    if (!still) video.play().catch(() => {})
  }
})

onBeforeUnmount(() => {
  gone = true
  carousel?.destroy()
  for (const hls of streams) hls.destroy()
  for (const video of root.value?.querySelectorAll('video') ?? []) video.pause()
})

// In the plain row a mouse wheel moves sideways too, and the arrow keys go along one item.
function onWheel(event: WheelEvent): void {
  if (!carousel && Math.abs(event.deltaY) > Math.abs(event.deltaX)) list.value!.scrollLeft += event.deltaY
}

function step(direction: number): void {
  if (carousel) return carousel.step(direction)
  const row = list.value!
  const items = Array.from(row.children) as HTMLElement[]
  const middle = row.scrollLeft + row.clientWidth / 2
  const centres = items.map((item) => item.offsetLeft + item.offsetWidth / 2)
  const at = centres.reduce((best, centre, i) => (Math.abs(centre - middle) < Math.abs(centres[best]! - middle) ? i : best), 0)
  const to = centres[Math.min(Math.max(at + direction, 0), items.length - 1)]!
  row.scrollTo({left: to - row.clientWidth / 2, behavior: 'smooth'})
}

defineExpose({step})
</script>

<template>
  <section ref="root" data-glass-carousel class="glass-carousel" :aria-label="`${title}: images and video`">
    <canvas aria-hidden="true" data-glass-carousel-canvas class="glass-carousel__canvas"></canvas>
    <div class="glass-carousel__collection">
      <div ref="list" data-glass-carousel-list class="glass-carousel__list" @click.self="emit('blank')" @wheel.passive="onWheel">
        <div v-for="(visual, i) in props.visuals" :key="i" data-glass-carousel-item class="glass-carousel__item">
          <img
            v-if="visual.kind === 'image'"
            :key="String(plain)"
            :src="large(visual.image.src)"
            :alt="visual.image.alt || title"
            :data-aspect="visual.image.width / visual.image.height"
            :crossorigin="plain ? undefined : 'anonymous'"
            loading="eager"
            draggable="false"
            data-glass-carousel-image
            class="glass-carousel__item-img"
          />
          <video
            v-else
            :poster="poster(visual.playbackId)"
            :data-playback-id="visual.playbackId"
            :data-aspect="visual.aspect"
            :aria-label="`${title}: video`"
            crossorigin="anonymous"
            muted
            loop
            playsinline
            preload="auto"
            data-glass-carousel-image
            class="glass-carousel__item-img"
          ></video>
        </div>
      </div>
    </div>
    <div data-glass-carousel-counter class="glass-carousel__counter"></div>
  </section>
</template>
