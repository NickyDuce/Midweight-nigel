<script setup lang="ts">
import {computed, onMounted, ref} from 'vue'
import gsap from 'gsap'
import {fetchSiteData} from '../lib/sanity'
import {fallback} from '../data/fallback'

const config = useRuntimeConfig()

// Same key as the other pages, so the client shares one fetch when it moves between them.
const {data: cms} = await useAsyncData('site-data', () =>
  fetchSiteData(String(config.public.sanityProjectId), String(config.public.sanityDataset), String(config.public.sanityApiHost)),
)

const settings = computed(() => cms.value?.settings ?? fallback.settings)

// The heading and the cards come from the About document in Sanity. Until it has them, the copy from the design shows.
const heading = computed(() => cms.value?.about?.heading || fallback.aboutPage.heading)
const availability = computed(() => settings.value.availabilityLabel || fallback.settings.availabilityLabel)
const sections = computed(() =>
  cms.value?.aboutSections?.length ? cms.value.aboutSections : fallback.aboutPage.sections,
)

// The first card is reserved for the video. The first Mux video in the About media column plays there.
const video = computed(() => cms.value?.media?.find((m) => m.video)?.video ?? null)
const muxReady = ref(false)

// The plus icon and the availability dot are the project's own files.
const icons = {
  plus: '/graphics/plus-rest.svg',
  dot: '/graphics/Availability Status _ available.svg',
}

onMounted(async () => {
  if (!video.value) return
  try {
    await import('@mux/mux-player')
    muxReady.value = true
  } catch (error) {
    console.warn('Mux player failed to load. The video is hidden.', error)
  }
})

// Magnetic pull on the plus icon: within a short radius of the circle, the plus leans toward the pointer and springs back
// when the pointer moves away or leaves the card. Only fine pointers get it, and it waits for reduced motion.
const magnetOn = ref(false)
const MAGNET_RADIUS = 90
const MAGNET_PULL = 0.35
const MAGNET_MAX = 8

onMounted(() => {
  magnetOn.value =
    window.matchMedia('(hover: hover) and (pointer: fine)').matches &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches
})

const clampPull = (v: number) => Math.max(-MAGNET_MAX, Math.min(MAGNET_MAX, v))

const pullPlus = (event: PointerEvent) => {
  if (!magnetOn.value) return
  const card = event.currentTarget as HTMLElement
  const circle = card.querySelector<HTMLElement>('.about-item-icon')
  const plus = card.querySelector<HTMLElement>('.about-item-icon img')
  if (!circle || !plus) return
  const box = circle.getBoundingClientRect()
  const dx = event.clientX - (box.left + box.width / 2)
  const dy = event.clientY - (box.top + box.height / 2)
  if (Math.hypot(dx, dy) < MAGNET_RADIUS) {
    gsap.to(plus, {x: clampPull(dx * MAGNET_PULL), y: clampPull(dy * MAGNET_PULL), duration: 0.6, ease: 'power3.out', overwrite: 'auto'})
  } else {
    gsap.to(plus, {x: 0, y: 0, duration: 1.2, ease: 'elastic.out(1, 0.3)', overwrite: 'auto'})
  }
}

const releasePlus = (event: PointerEvent) => {
  const plus = (event.currentTarget as HTMLElement).querySelector<HTMLElement>('.about-item-icon img')
  if (plus) gsap.to(plus, {x: 0, y: 0, duration: 1.6, ease: 'elastic.out(1, 0.3)', overwrite: 'auto'})
}

// The card's directional hover (about.css): a light tint grows from the edge the pointer comes in at, and shrinks back
// toward the edge it leaves by. The size covers the card at its open height, so the tint still reaches every corner when
// the card opens under the pointer. Mouse only.
const OPEN_HEIGHT = 335
const hover = ref<Record<number, {x: number; y: number; size: number; hot: boolean}>>({})

const hoverAt = (event: PointerEvent, i: number, hot: boolean) => {
  if (event.pointerType !== 'mouse') return
  const box = (event.currentTarget as HTMLElement).getBoundingClientRect()
  hover.value[i] = {
    x: event.clientX - box.left,
    y: event.clientY - box.top,
    size: Math.hypot(box.width, OPEN_HEIGHT) * 2,
    hot,
  }
}

const hoverStyle = (i: number) => {
  const h = hover.value[i]
  return h ? {'--hover-x': `${h.x}px`, '--hover-y': `${h.y}px`, '--hover-size': `${h.size}px`} : undefined
}

const enterCard = (event: PointerEvent, i: number) => hoverAt(event, i, true)

const leaveCard = (event: PointerEvent, i: number) => {
  hoverAt(event, i, false)
  releasePlus(event)
}

// Each card opens and closes on its own, so several can be open at once.
const openItems = ref<number[]>([])
const isOpen = (i: number) => openItems.value.includes(i)
const toggle = (i: number) => {
  openItems.value = isOpen(i) ? openItems.value.filter((n) => n !== i) : [...openItems.value, i]
}

useHead({
  title: computed(() => `About — ${settings.value.ownerShortName}`),
  meta: [{name: 'description', content: computed(() => heading.value)}],
})
</script>

<template>
  <main class="about">
    <SiteNav :owner-name="settings.ownerShortName" current="about" />

    <div class="about-heading">
      <h1 class="about-title">{{ heading }}</h1>
      <p class="about-availability">
        <img :src="icons.dot" alt="" width="6" height="6" />
        <span>{{ availability }}</span>
      </p>
    </div>

    <ul class="about-accordion">
      <li
        v-for="(section, i) in sections"
        :key="section.number || i"
        class="about-item"
        :class="{'is-open': isOpen(i), 'is-media': i === 0, 'is-hot': hover[i]?.hot}"
        :style="hoverStyle(i)"
        @pointerenter="enterCard($event, i)"
        @pointermove="pullPlus"
        @pointerleave="leaveCard($event, i)"
      >
        <button
          class="about-item-top"
          type="button"
          :aria-expanded="isOpen(i)"
          :aria-controls="`about-panel-${i}`"
          @click="toggle(i)"
        >
          <span class="about-item-icon">
            <img :src="icons.plus" alt="" width="14" height="14" />
          </span>
          <span class="about-item-title">{{ section.heading }}</span>
        </button>
        <div :id="`about-panel-${i}`" class="about-item-content">
          <div v-if="i === 0 && video && muxReady" class="about-item-video">
            <mux-player
              :playback-id="video.playbackId"
              stream-type="on-demand"
              autoplay
              muted
              playsinline
              nohotkeys
              style="--controls: none; --media-object-fit: cover"
              :metadata-video-title="section.heading"
            ></mux-player>
          </div>
          <div v-else-if="i !== 0 && section.paragraphs?.length" class="about-item-body">
            <p v-for="(paragraph, j) in section.paragraphs" :key="j">{{ paragraph }}</p>
          </div>
        </div>
      </li>
    </ul>
  </main>
</template>
