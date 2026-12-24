<script setup lang="ts">
import {computed, nextTick, onBeforeUnmount, onMounted, ref, watch} from 'vue'
import gsap from 'gsap'
import {CustomEase} from 'gsap/CustomEase'

/*
 * The reel of a project's videos, in the panel beside the hero video. With more than one it scrolls on to the next by
 * itself, with a pill of dots at its foot; a tap or click shows the next one, and a swipe on touch steps either way. A
 * pause button appears beside the dots on hover or keyboard focus (always on touch). It holds while off screen, while the
 * pointer or the keyboard is on the pagination, and once paused. Reduced motion never scrolls by itself. Only the video
 * showing plays.
 */
const props = defineProps<{videos: {playbackId: string}[]; title: string}>()

/** Seconds each video shows before the reel moves on. */
const HOLD = 8

if (import.meta.client) {
  gsap.registerPlugin(CustomEase)
  CustomEase.create('slideshow-wipe', '0.625, 0.05, 0, 1')
}

const root = ref<HTMLElement | null>(null)
const index = ref(0)
const paused = ref(false)
const held = ref(false)
const inView = ref(false)
const reduced = ref(false)
// A player mounts when its video is showing or next in line, and then stays.
const loaded = ref(new Set([0, 1]))
const many = computed(() => props.videos.length > 1)

let timer: gsap.core.Tween | null = null
let observer: IntersectionObserver | null = null

const poster = (playbackId: string) => `url("https://image.mux.com/${playbackId}/thumbnail.webp?width=1500")`

function sync(): void {
  timer?.paused(paused.value || held.value || !inView.value)
}

/** Starts the current video's time on the reel again. */
function restart(): void {
  timer?.kill()
  timer = null
  if (reduced.value || !many.value) return
  timer = gsap.delayedCall(HOLD, () => void go((index.value + 1) % props.videos.length, 1))
  sync()
}

/** Scrolls to a video: from the right going forward, from the left going back. */
async function go(to: number, direction = to > index.value ? 1 : -1): Promise<void> {
  const slides = Array.from(root.value?.querySelectorAll<HTMLElement>('.pp-reel-slide') ?? [])
  const from = slides[index.value]
  const next = slides[to]
  if (to === index.value || !from || !next) return
  loaded.value.add(to).add((to + 1) % props.videos.length)
  index.value = to
  restart()
  await nextTick()
  gsap.killTweensOf(slides)
  for (const slide of slides) if (slide !== from && slide !== next) gsap.set(slide, {autoAlpha: 0, xPercent: 0})
  const motion = {duration: reduced.value ? 0 : 1, ease: 'slideshow-wipe'}
  gsap.set([from, next], {autoAlpha: 1})
  gsap.fromTo(next, {xPercent: 100 * direction}, {xPercent: 0, ...motion})
  gsap.fromTo(from, {xPercent: 0}, {xPercent: -100 * direction, ...motion, onComplete: () => void gsap.set(from, {autoAlpha: 0})})
}

function step(direction: number): void {
  const n = props.videos.length
  void go((index.value + direction + n) % n, direction)
}

// A tap or click shows the next video; a horizontal swipe on touch steps either way. The page scrolls normally over it.
let start: {x: number; y: number} | null = null
function onDown(event: PointerEvent): void {
  const onControls = (event.target as Element).closest('.pp-reel-controls')
  start = event.button === 0 && many.value && !onControls ? {x: event.clientX, y: event.clientY} : null
}
function onUp(event: PointerEvent): void {
  if (!start) return
  const dx = event.clientX - start.x
  const dy = event.clientY - start.y
  start = null
  if (Math.hypot(dx, dy) < 10) step(1)
  else if (event.pointerType !== 'mouse' && Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy)) step(dx < 0 ? 1 : -1)
}

function hold(event: Event, value: boolean): void {
  if (event instanceof PointerEvent && event.pointerType !== 'mouse') return
  if (value && event.type === 'focusin' && !(event.target as HTMLElement).matches(':focus-visible')) return
  held.value = value
}

watch([paused, held, inView], sync)

onMounted(() => {
  reduced.value = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (!root.value) return
  observer = new IntersectionObserver((entries) => (inView.value = entries.some((entry) => entry.intersectionRatio >= 0.35)), {
    threshold: [0, 0.35],
  })
  observer.observe(root.value)
  restart()
})

onBeforeUnmount(() => {
  timer?.kill()
  observer?.disconnect()
  gsap.killTweensOf(Array.from(root.value?.querySelectorAll('.pp-reel-slide') ?? []))
})
</script>

<template>
  <div ref="root" class="pp-reel" :class="{'is-tappable': many}" @pointerdown="onDown" @pointerup="onUp" @pointercancel="start = null">
    <div
      v-for="(video, i) in videos"
      :key="video.playbackId"
      class="pp-reel-slide"
      :style="{backgroundImage: loaded.has(i) ? poster(video.playbackId) : undefined}"
      :aria-hidden="i === index ? undefined : 'true'"
    >
      <LiveVideo v-if="loaded.has(i)" :playback-id="video.playbackId" :title="title" :active="i === index" />
    </div>

    <div
      v-if="many"
      class="pp-reel-controls"
      @pointerenter="hold($event, true)"
      @pointerleave="hold($event, false)"
      @focusin="hold($event, true)"
      @focusout="hold($event, false)"
    >
      <ul class="pp-reel-dots" aria-label="Videos">
        <li v-for="(video, i) in videos" :key="video.playbackId">
          <button
            type="button"
            class="pp-reel-dot"
            :class="{'is-active': i === index}"
            :aria-label="`Show video ${i + 1} of ${videos.length}`"
            :aria-current="i === index ? 'true' : undefined"
            @click="go(i)"
          ></button>
        </li>
      </ul>
      <button
        v-if="!reduced"
        type="button"
        class="pp-reel-toggle"
        :class="{'is-paused': paused}"
        :aria-label="paused ? 'Resume auto scroll' : 'Pause auto scroll'"
        @click="paused = !paused"
      ></button>
    </div>
  </div>
</template>
