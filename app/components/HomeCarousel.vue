<script setup lang="ts">
import {computed, onBeforeUnmount, onMounted, ref} from 'vue'
import gsap from 'gsap'
import type {ImageMedia, Project, Testimonial, VideoMedia} from '../lib/content'
import LiveVideo from './LiveVideo.vue'

/**
 * The phone home: client quotes on a loop (the owner's name and availability until there are some), then the projects
 * in one horizontal row that snaps, so the project in the middle of the screen is the one showing. Each project's
 * visuals share one square frame, which moves on to the next by itself; a glass pill of dots shows which one is showing
 * and changes it. A tap on the frame or the plus raises the project's pop-up
 * over the visual, in glass: its details and a button to its page (Figma frame 184:900). A second tap or a scroll fades
 * it away. The visuals run in order: the cover, the videos, the gallery and then the sections. A project with no media
 * shows one grey frame. The desktop track (scripts/track.ts) is not used here.
 */
const props = defineProps<{projects: Project[]; name: string; availability: string; quotes: Testimonial[]}>()

const plusIcon = '/graphics/plus-rest.svg'
const availabilityDot = '/graphics/Availability Status _ available.svg'

type Visual =
  | {kind: 'image'; image: ImageMedia}
  | {kind: 'video'; playbackId: string; title: string}
  | {kind: 'empty'}

function videoVisual(project: Project, video: VideoMedia): Visual {
  return {kind: 'video', playbackId: video.playbackId, title: `${project.title} video ${video.playbackId.slice(0, 4)}`}
}

function visualsOf(project: Project): Visual[] {
  const visuals: Visual[] = []
  if (project.cover) visuals.push({kind: 'image', image: project.cover})
  for (const video of project.videos) visuals.push(videoVisual(project, video))
  for (const image of project.gallery) visuals.push({kind: 'image', image})
  for (const section of project.sections) {
    if (section.image) visuals.push({kind: 'image', image: section.image})
    if (section.video) visuals.push(videoVisual(project, section.video))
  }
  return visuals.length ? visuals : [{kind: 'empty'}]
}

/** The visual each project is showing, by project id. A project not in the map shows its first visual. */
const shown = ref<Record<string, number>>({})

function show(id: string, index: number): void {
  shown.value = {...shown.value, [id]: index}
  autoRestart()
}

/** The project whose pop-up is up, by id. One at a time. */
const openId = ref<string | null>(null)

/*
 * The card in the middle of the row moves on to its next visual every HOLD milliseconds. It waits while a pop-up is up,
 * while the tab is hidden and, with reduced motion, altogether. A tap on a dot starts the wait again.
 */
const HOLD = 4000
let auto: ReturnType<typeof setInterval> | undefined
let autoOn = false

function advance(): void {
  const track = trackEl.value
  if (!track || !phone?.matches || openId.value !== null || document.hidden) return
  const row = track.getBoundingClientRect()
  const middle = row.left + row.width / 2
  const at = Array.from(track.querySelectorAll<HTMLElement>('.home-carousel-card')).findIndex((card) => {
    const r = card.getBoundingClientRect()
    return r.left <= middle && r.right >= middle
  })
  const card = cards.value[at]
  if (!card || card.visuals.length < 2) return
  shown.value = {...shown.value, [card.project.id]: (card.index + 1) % card.visuals.length}
}

function autoRestart(): void {
  clearInterval(auto)
  if (autoOn) auto = setInterval(advance, HOLD)
}

function toggle(id: string): void {
  openId.value = openId.value === id ? null : id
}

function close(): void {
  openId.value = null
}

/** The line under a project's description: what it is and its year, whichever are filled in. */
function factsOf(project: Project): string {
  const type = project.projectType || project.categories.join(' / ')
  return [type, /^\d{4}/.exec(project.date)?.[0]].filter(Boolean).join(' · ')
}

// A second tap anywhere closes the pop-up. The frames and pluses toggle it themselves. This listens for the click, not
// the press, so the pop-up is still there to take the tap and it cannot fall through to the frame and reopen it.
function onClick(event: MouseEvent): void {
  if (openId.value === null) return
  if (event.target instanceof Element && event.target.closest('[data-pop-toggle]')) return
  close()
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') close()
}

// A scroll closes it too. A swipe counts even where the page has nothing to scroll.
const SWIPE = 10 // px a finger moves before a touch is a swipe rather than a tap
let touch: {x: number; y: number} | null = null

function onTouchstart(event: TouchEvent): void {
  const point = event.touches[0]
  touch = point ? {x: point.clientX, y: point.clientY} : null
}

function onTouchmove(event: TouchEvent): void {
  const point = event.touches[0]
  if (point && touch && Math.hypot(point.clientX - touch.x, point.clientY - touch.y) > SWIPE) close()
}

const listeners = new AbortController()

onMounted(() => {
  const options = {passive: true, signal: listeners.signal}
  document.addEventListener('click', onClick, {capture: true, signal: listeners.signal})
  document.addEventListener('keydown', onKeydown, options)
  document.addEventListener('touchstart', onTouchstart, options)
  document.addEventListener('touchmove', onTouchmove, options)
  window.addEventListener('scroll', close, options)
  window.addEventListener('wheel', close, options)
})

onBeforeUnmount(() => listeners.abort())

const cards = computed(() =>
  props.projects.map((project) => {
    const visuals = visualsOf(project)
    const index = Math.min(shown.value[project.id] ?? 0, visuals.length - 1)
    const visual: Visual = visuals[index] ?? {kind: 'empty'}
    return {project, visuals, index, visual}
  }),
)

/**
 * Parallax on the phone: each image drifts against the scroll, so it moves more slowly than its card. A card's position
 * from the middle of the row sets its drift, and the drift eases toward that position every frame, so the motion keeps
 * flowing after a flick rather than stopping dead. Reduced motion turns it off.
 */
const trackEl = ref<HTMLElement | null>(null)
const SMOOTHING = 10 // how fast the drift catches up, per second: higher is snappier
const drift = new Map<HTMLElement, number>()
let phone: MediaQueryList | null = null

function tickDrift(_time: number, deltaMs: number): void {
  const track = trackEl.value
  if (!track || !phone?.matches) return
  const cards = Array.from(track.querySelectorAll<HTMLElement>('.home-carousel-card'))
  const row = track.getBoundingClientRect()
  const middle = row.left + row.width / 2
  // Read every card before writing any: alternating reads and writes would recalculate the style once per card.
  const targets = cards.map((card) => {
    const r = card.getBoundingClientRect()
    return gsap.utils.clamp(-1, 1, (r.left + r.width / 2 - middle) / row.width)
  })
  const ease = 1 - Math.exp(-(deltaMs / 1000) * SMOOTHING)
  cards.forEach((card, i) => {
    const before = drift.get(card) ?? 0
    const after = before + ((targets[i] ?? 0) - before) * ease
    if (Math.abs(after - before) < 0.0005) return
    drift.set(card, after)
    card.style.setProperty('--drift', after.toFixed(4))
  })
}

onMounted(() => {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  phone = window.matchMedia('(max-width: 899px)')
  gsap.ticker.add(tickDrift)
  autoOn = true
  autoRestart()
})

onBeforeUnmount(() => {
  gsap.ticker.remove(tickDrift)
  clearInterval(auto)
})
</script>

<template>
  <section class="home-carousel" aria-label="Projects" data-animate>
    <QuoteLoop v-if="quotes.length" class="home-carousel-quote" :quotes="quotes" />
    <div v-else class="home-carousel-intro">
      <p class="home-carousel-name">{{ name }}</p>
      <p v-if="availability" class="home-carousel-status">
        <img :src="availabilityDot" alt="" width="6" height="6" />
        <span>{{ availability }}</span>
      </p>
    </div>

    <ul ref="trackEl" class="home-carousel-track" data-lenis-prevent-horizontal @scroll.passive="close">
      <li v-for="card in cards" :key="card.project.id" class="home-carousel-card">
        <div class="home-carousel-frame">
          <div :key="`${card.project.id}-${card.index}`" class="home-carousel-media">
            <img
              v-if="card.visual.kind === 'image'"
              :src="card.visual.image.src"
              :srcset="card.visual.image.srcset"
              sizes="calc(100vw - 24px)"
              :width="card.visual.image.width"
              :height="card.visual.image.height"
              :alt="card.visual.image.alt || card.project.title"
              loading="lazy"
              decoding="async"
            />
            <LiveVideo
              v-else-if="card.visual.kind === 'video'"
              :playback-id="card.visual.playbackId"
              :title="card.visual.title"
            />
          </div>
          <button
            type="button"
            class="home-carousel-tap"
            data-pop-toggle
            :aria-expanded="openId === card.project.id"
            :aria-label="`Details of ${card.project.title}`"
            @click="toggle(card.project.id)"
          ></button>

          <Transition name="hc-pop" :duration="300">
            <div v-if="openId === card.project.id" class="home-carousel-pop">
              <div class="home-carousel-pop__card">
                <p class="home-carousel-pop__title">{{ card.project.title }}</p>
                <p v-if="card.project.synopsis" class="home-carousel-pop__text">{{ card.project.synopsis }}</p>
                <p v-if="factsOf(card.project)" class="home-carousel-pop__facts">{{ factsOf(card.project) }}</p>
              </div>
              <NuxtLink class="home-carousel-pop__view" :to="`/work/${card.project.slug}`">
                View project <span aria-hidden="true">→</span>
              </NuxtLink>
            </div>
          </Transition>

          <div class="home-carousel-controls">
            <ul class="slider-project-dots">
              <li v-for="(_, i) in card.visuals" :key="i" class="slider-project-dot">
                <button
                  type="button"
                  class="slider-project-dot-button"
                  :class="{'is-active': i === card.index}"
                  :aria-label="`Show visual ${i + 1} of ${card.visuals.length}`"
                  :aria-current="i === card.index ? 'true' : undefined"
                  @click="show(card.project.id, i)"
                >
                  <span class="slider-project-dot-button-icon" aria-hidden="true">
                    <svg viewBox="0 0 20 20"><circle r="10" cx="10" cy="10" fill="currentColor" /></svg>
                  </span>
                </button>
              </li>
            </ul>
            <button
              type="button"
              class="home-carousel-plus"
              data-pop-toggle
              :aria-expanded="openId === card.project.id"
              :aria-label="`Details of ${card.project.title}`"
              @click="toggle(card.project.id)"
            >
              <img :src="plusIcon" alt="" width="14" height="14" />
            </button>
          </div>
        </div>
      </li>
    </ul>
  </section>
</template>
