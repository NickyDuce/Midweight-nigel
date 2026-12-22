<script setup lang="ts">
import {computed, onBeforeUnmount, onMounted, ref} from 'vue'
import type {Project} from '../lib/content'
import {blockOf, loopFrom, type ViewMode} from '../lib/project-page'

/*
 * The vertical infinite scroller. It shows the media of every project in order, starting with the
 * project on the page and wrapping round. Three copies of the loop hide the seam. The reader starts
 * in the middle copy. When a scroll reaches the first or the last copy, the position moves one loop
 * back or forward, so the scroll never runs out. Copies other than the middle one are hidden from
 * screen readers.
 */
const props = defineProps<{
  projects: Project[]
  startIndex: number
  view: ViewMode
}>()

const loops = computed(() => loopFrom(props.projects, props.startIndex).map((p) => blockOf(p, props.view)))
const copies = [0, 1, 2]
const hasVideo = computed(() => loops.value.some((block) => block.tiles.some((tile) => tile.kind === 'video')))

// The Mux player loads on first use, so pages without video don't pay for it.
const muxReady = ref(false)

const root = ref<HTMLElement | null>(null)
let loopHeight = 0
let observer: ResizeObserver | undefined

function measure(): void {
  loopHeight = root.value?.querySelector<HTMLElement>('[data-loop="1"]')?.offsetHeight ?? 0
}

function wrap(): void {
  const el = root.value
  if (!el || !loopHeight) return
  if (el.scrollTop < loopHeight * 0.5) el.scrollTop += loopHeight
  else if (el.scrollTop > loopHeight * 1.5) el.scrollTop -= loopHeight
}

// On desktop, a wheel or trackpad scroll anywhere on the page moves the visuals, not only the pointer over them.
// Mobile stacks the page, so its scrolling stays native.
const DESKTOP_QUERY = '(min-width: 900px)'

function onWheel(event: WheelEvent): void {
  const el = root.value
  if (!el || !loopHeight) return
  if (!window.matchMedia(DESKTOP_QUERY).matches) return
  // Over the scroller the browser scrolls it natively, so it is left alone.
  if (event.target instanceof Node && el.contains(event.target)) return

  event.preventDefault()
  // Line and page deltas become pixels, so every device scrolls at a similar speed.
  const scale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? el.clientHeight : 1
  el.scrollTop += event.deltaY * scale
}

onMounted(async () => {
  const el = root.value
  if (!el) return
  window.addEventListener('wheel', onWheel, {passive: false})
  measure()
  el.scrollTop = loopHeight

  // The middle loop changes height when the layout or the images change. Keep the reader's place within the loop.
  const middle = el.querySelector<HTMLElement>('[data-loop="1"]')
  if (middle) {
    observer = new ResizeObserver(() => {
      const ratio = loopHeight ? el.scrollTop / loopHeight : 1
      measure()
      if (loopHeight) el.scrollTop = ratio * loopHeight
    })
    observer.observe(middle)
  }

  if (hasVideo.value) {
    try {
      await import('@mux/mux-player')
      muxReady.value = true
    } catch (error) {
      console.warn('Mux player failed to load. Videos are hidden.', error)
    }
  }
})

onBeforeUnmount(() => {
  observer?.disconnect()
  window.removeEventListener('wheel', onWheel)
})
</script>

<template>
  <div ref="root" class="project-scroller" tabindex="0" aria-label="Project media" @scroll="wrap">
    <div
      v-for="copy in copies"
      :key="copy"
      class="loop"
      :data-loop="copy"
      :aria-hidden="copy === 1 ? undefined : 'true'"
    >
      <div
        v-for="block in loops"
        :key="`${copy}-${block.slug}`"
        class="block"
        :class="{'block--grid': block.grid}"
      >
        <template v-for="(tile, t) in block.tiles" :key="t">
          <div v-if="tile.kind === 'text'" class="tile-text">
            <p v-if="tile.heading" class="tile-heading">{{ tile.heading }}</p>
            <p v-if="tile.body" class="tile-body">{{ tile.body }}</p>
          </div>
          <figure v-else-if="tile.kind === 'image'" class="tile">
            <div class="tile-media" :style="{'--ratio': `${tile.image.width} / ${tile.image.height}`}">
              <img
                :src="tile.image.src"
                :srcset="tile.image.srcset"
                :sizes="block.grid ? '290px' : '600px'"
                :width="tile.image.width"
                :height="tile.image.height"
                :alt="tile.image.alt || block.title"
                loading="lazy"
                decoding="async"
              />
            </div>
            <figcaption v-if="tile.image.caption" class="tile-caption">{{ tile.image.caption }}</figcaption>
          </figure>
          <div v-else-if="tile.kind === 'video' && muxReady" class="tile-media tile-media--video">
            <mux-player
              :playback-id="tile.video.playbackId"
              stream-type="on-demand"
              autoplay
              muted
              loop
              playsinline
              nohotkeys
              :metadata-video-title="tile.title"
              style="--controls: none"
            ></mux-player>
          </div>
          <div
            v-else
            class="tile-media tile-media--empty"
            :style="{'--ratio': tile.kind === 'placeholder' ? tile.ratio : '16 / 9'}"
          ></div>
        </template>
      </div>
    </div>
  </div>
</template>
