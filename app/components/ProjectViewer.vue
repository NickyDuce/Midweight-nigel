<script setup lang="ts">
import {computed, onBeforeUnmount, onMounted, ref} from 'vue'
import gsap from 'gsap'
import type {DetailPill} from '../lib/project-page'
import {setDirectionalHover} from '../scripts/directional-hover'

/*
 * The open project's image container, as in the Figma frames. It shows one visual at a time, and the scroll ruler beside
 * it reads that visual's place in the project. The scroll speed sets the pace: a fast scroll brings the next visual in
 * quickly, a slow one brings it in slowly, and the ruler moves over the same time.
 *
 * On a wide screen the wheel steps through the visuals (ProjectCollection), a horizontal swipe on touch steps, and a drag
 * along the ruler scrubs. On a phone the viewer's track scrolls on its own, with its scrollbar hidden, while the title row
 * stays put: the image card holds near the top of the track while the track scrolls through the visuals (project.css), and
 * the visual follows the card's place in the track. Once the visuals are through, the card drops to the bottom of the
 * track. A press or a drag on the ruler scrolls the track to that place. A visual is an image or a video. A visual with
 * neither is a grey placeholder.
 */

interface ViewerVisual {
  key: string
  src: string | null
  srcset: string | null
  playbackId: string | null
  title: string
}

const props = defineProps<{visuals: ViewerVisual[]; details: DetailPill[]; lifted: boolean}>()

// The attribute pills' directional hover (project.css): the circle grows from the edge the pointer enters by.
const pillEnter = (event: PointerEvent) => setDirectionalHover(event.currentTarget as HTMLElement, event, true)
const pillLeave = (event: PointerEvent) => setDirectionalHover(event.currentTarget as HTMLElement, event, false)

/** Where the image card holds on a phone: 42 px down the track, so the pill row (42 px above the card) sits at the track's top edge. */
const HOLD = 42
/** The card's height on a phone (project.css). */
const CARD_HEIGHT = 360

const narrow = (): boolean => window.matchMedia('(max-width: 899px)').matches
const reduced = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches

const trackEl = ref<HTMLElement | null>(null)
const viewerEl = ref<HTMLElement | null>(null)

const index = ref(0)
const direction = ref(1)
const pace = ref(600)
const total = computed(() => props.visuals.length)
const current = computed<ViewerVisual | null>(() => props.visuals[index.value] ?? null)

// The ruler's position, 0 to 1. On a wide screen it is tweened, so it moves over the same time as the visual that comes in.
// On a phone it follows the page scroll.
const marker = {value: 0}
const progress = ref(0)
let tween: gsap.core.Tween | null = null

/** The time a visual takes to come in: 900 ms at a standstill and 260 ms at full speed. */
function paceFor(speed: number): number {
  return Math.round(900 - 640 * Math.min(Math.max(speed, 0), 1))
}

function positionOf(i: number): number {
  return total.value > 1 ? i / (total.value - 1) : 0
}

/** Sets the visual on screen, and the pace it comes in at. */
function setIndex(i: number, speed: number, dir: number): void {
  if (i === index.value) return
  pace.value = paceFor(speed)
  direction.value = dir
  index.value = i
}

/** A wide screen: shows visual i, and tweens the ruler to its place over the same time. */
function goTo(i: number, speed: number, dir: number): void {
  if (total.value === 0 || i === index.value) return
  setIndex(i, speed, dir)
  tween?.kill()
  tween = gsap.to(marker, {
    value: positionOf(i),
    duration: pace.value / 1000,
    ease: 'power2.out',
    onUpdate: () => {
      progress.value = marker.value
    },
  })
}

/**
 * The phone's geometry. The card travels 60 vh for each visual after the first. Once the visuals are through, its drop takes
 * it from the hold point to the bottom of the track. The track is the screen's height below the title row.
 */
function geometry(): {range: number; drop: number} {
  const track = trackEl.value
  if (!track || !narrow() || total.value < 2) return {range: 0, drop: 0}
  return {
    range: (total.value - 1) * 0.6 * window.innerHeight,
    drop: Math.max(0, track.clientHeight - HOLD - CARD_HEIGHT),
  }
}

/**
 * Sets the spacer after the card: the room the track needs to scroll through the travel and the drop. Its scroll range is
 * the spacer's share of the track's content beyond the track's own height, so the card can reach the drop.
 */
function syncSpacer(): void {
  const track = trackEl.value
  if (!track) return
  const {range, drop} = geometry()
  const spacer = range > 0 ? Math.max(0, track.clientHeight + range + drop - CARD_HEIGHT) : 0
  track.style.setProperty('--spacer', `${spacer}px`)
}

/** The place of the image card in its track: 0 at the start, and 1 once the visuals are through. */
function scrollProgress(): number {
  const track = trackEl.value
  if (!track) return 0
  const {range} = geometry()
  if (range <= 0) return 0
  return gsap.utils.clamp(0, 1, track.scrollTop / range)
}

/** Drops the card to the bottom of the track after the last visual, and raises it again when the track scrolls back. */
function applyDrop(): void {
  const track = trackEl.value
  const viewer = viewerEl.value
  if (!track || !viewer) return
  const {range, drop} = geometry()
  const offset = range > 0 ? gsap.utils.clamp(0, drop, track.scrollTop - range) : 0
  viewer.style.transform = offset > 0 ? `translate3d(0, ${offset}px, 0)` : ''
}

/** Scrolls the track so the card sits at place p. Place 1 is the last visual, with the card dropped. */
function scrollToProgress(p: number, behavior: ScrollBehavior): void {
  const track = trackEl.value
  if (!track) return
  const {range, drop} = geometry()
  const q = gsap.utils.clamp(0, 1, p)
  const along = q >= 1 ? range + drop : q * range
  track.scrollTo({top: along, behavior: reduced() ? 'auto' : behavior})
}

// On a phone the track's scroll drives the visuals. The scroll speed sets their pace.
let lastY = 0
let lastT = 0
let scrollSpeed = 0

function onScroll(): void {
  if (!narrow()) {
    applyDrop()
    return
  }
  const now = performance.now()
  const y = trackEl.value?.scrollTop ?? 0
  const v = Math.abs(y - lastY) / Math.max(now - lastT, 1) // px a millisecond
  lastY = y
  lastT = now
  scrollSpeed += (Math.min(v / 1.2, 1) - scrollSpeed) * 0.3

  const p = scrollProgress()
  tween?.kill()
  marker.value = p
  progress.value = p
  applyDrop()
  if (total.value < 2) return
  const i = Math.round(p * (total.value - 1))
  setIndex(i, scrollSpeed, i > index.value ? 1 : -1)
}

/** Moves one visual on: forward for a positive direction, back for a negative one. Used by the wheel and the ruler's keys. */
function step(dir: number, speed = 0.5): void {
  if (total.value < 2) return
  const n = total.value
  const next = (index.value + (dir > 0 ? 1 : -1) + n) % n
  if (narrow()) {
    scrollToProgress(positionOf(next), 'smooth')
    return
  }
  goTo(next, speed, dir > 0 ? 1 : -1)
}

/** Moves to a point on the ruler (0 to 1), as a press or a drag on it does. */
function scrub(position: number, speed: number): void {
  if (total.value < 2) return
  if (narrow()) {
    scrollToProgress(gsap.utils.clamp(0, 1, position), 'auto')
    return
  }
  const i = Math.round(gsap.utils.clamp(0, 1, position) * (total.value - 1))
  goTo(i, speed, i > index.value ? 1 : -1)
}

/** A dot of the pagination: a phone scrolls the track to that visual, and a wide screen tweens the visual in. */
function jump(i: number): void {
  if (total.value < 2 || i === index.value) return
  if (narrow()) {
    scrollToProgress(positionOf(i), 'smooth')
    return
  }
  goTo(i, 0.5, i > index.value ? 1 : -1)
}

// A horizontal swipe on touch steps through the visuals on a wide screen. A mouse press does not, so a desktop drag does
// nothing. On a phone the page scroll does the work, so the swipe is off there.
let swipe: {x: number; t: number} | null = null

function onSwipeStart(event: PointerEvent): void {
  if (narrow() || event.pointerType === 'mouse' || (event.target as Element).closest('.scroll-ruler')) return
  swipe = {x: event.clientX, t: performance.now()}
}

function onSwipeEnd(event: PointerEvent): void {
  if (!swipe) return
  const dx = event.clientX - swipe.x
  const seconds = Math.max(performance.now() - swipe.t, 1) / 1000
  swipe = null
  if (Math.abs(dx) < 40) return
  step(dx < 0 ? 1 : -1, Math.min(Math.abs(dx) / seconds / 1500, 1))
}

function onSwipeCancel(): void {
  swipe = null
}

defineExpose({step})

let resizeObserver: ResizeObserver | null = null

/** The track's size or the screen's has changed: the spacer, the drop and the visual all follow it. */
function onResize(): void {
  syncSpacer()
  onScroll()
}

onMounted(() => {
  lastY = trackEl.value?.scrollTop ?? 0
  lastT = performance.now()
  syncSpacer()
  resizeObserver = new ResizeObserver(onResize)
  if (trackEl.value) resizeObserver.observe(trackEl.value)
  window.addEventListener('resize', onResize)
  onScroll()
})

onBeforeUnmount(() => {
  resizeObserver?.disconnect()
  resizeObserver = null
  window.removeEventListener('resize', onResize)
  tween?.kill()
  tween = null
})
</script>

<template>
  <div ref="trackEl" class="viewer-track" data-lenis-prevent @scroll="onScroll">
    <section ref="viewerEl" class="viewer" :class="{'is-lifted': lifted}" aria-label="Project visuals">
      <div class="viewer-media" @pointerdown="onSwipeStart" @pointerup="onSwipeEnd" @pointercancel="onSwipeCancel">
        <div v-if="current" :key="current.key" class="viewer-visual" :style="{'--pace': pace + 'ms', '--dir': direction}">
          <img
            v-if="current.src"
            class="viewer-image"
            :src="current.src"
            :srcset="current.srcset ?? undefined"
            sizes="(min-width: 900px) 740px, 100vw"
            :alt="current.title"
          />
          <LiveVideo v-else-if="current.playbackId" :playback-id="current.playbackId" :title="current.title" />
        </div>
        <ScrollRuler class="viewer-ruler" :progress="progress" @seek="scrub" @step="step" />
        <!-- On a phone the pagination takes the ruler's place: the home page's pill of dots, one per visual. -->
        <ul v-if="total" class="slider-project-dots viewer-dots" aria-label="Visuals">
          <li v-for="(_, i) in visuals" :key="i" class="slider-project-dot">
            <button
              type="button"
              class="slider-project-dot-button"
              :class="{'is-active': i === index}"
              :aria-label="`Show visual ${i + 1} of ${total}`"
              :aria-current="i === index ? 'true' : undefined"
              @click="jump(i)"
            >
              <span class="slider-project-dot-button-icon" aria-hidden="true">
                <svg viewBox="0 0 20 20"><circle r="10" cx="10" cy="10" fill="currentColor" /></svg>
              </span>
            </button>
          </li>
        </ul>
      </div>

      <ul v-if="details.length" class="viewer-details">
        <li v-for="(detail, i) in details" :key="i">
          <a
            v-if="detail.href"
            class="viewer-pill"
            :href="detail.href"
            target="_blank"
            rel="noopener"
            @pointerenter="pillEnter"
            @pointerleave="pillLeave"
            >{{ detail.text }}</a
          >
          <span v-else class="viewer-pill" @pointerenter="pillEnter" @pointerleave="pillLeave">{{ detail.text }}</span>
        </li>
      </ul>
    </section>
  </div>
</template>
