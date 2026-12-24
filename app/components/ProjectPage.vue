<script setup lang="ts">
import {computed, onBeforeUnmount, onMounted, ref} from 'vue'
import gsap from 'gsap'
import Lenis from 'lenis'
import {fetchSiteData} from '../lib/sanity'
import {fallback} from '../data/fallback'
import {menuProjects} from '../data/home-projects'
import type {Project} from '../lib/content'
import {tilesOf} from '../lib/project-page'
import {placeGlass} from '../scripts/glass-hover'
import type {GalleryVisual} from './ProjectGallery.vue'

/*
 * A project's page, from the Figma frames "Project index rest" and "Project index active", as a stack of three cards:
 * the split hero (the brief and the project visual), then the detail cards with the pair of videos, then the closer
 * with three more projects. Each card holds in place while the next slides over it.
 */
const props = defineProps<{slug: string}>()

const config = useRuntimeConfig()
const {data: cms} = await useAsyncData('site-data', () =>
  fetchSiteData(String(config.public.sanityProjectId), String(config.public.sanityDataset), String(config.public.sanityApiHost)),
)
const settings = computed(() => cms.value?.settings ?? fallback.settings)
const projects = computed(() => menuProjects(cms.value?.projects))

const at = projects.value.findIndex((p) => p.slug === props.slug)
if (at < 0) throw createError({statusCode: 404, statusMessage: 'Project not found', fatal: true})
const project = computed(() => projects.value[at] as Project)

const headline = computed(() => project.value.headline || 'Work that functions with elegance.')
const availability = computed(() => settings.value.availabilityLabel || fallback.settings.availabilityLabel)
const roles = computed(() =>
  project.value.roles.length
    ? project.value.roles
    : project.value.role.split(/[,/]/).map((role) => role.trim()).filter(Boolean),
)
const hasRoles = computed(() => roles.value.length > 0 || project.value.rolesIntro !== '')
const hasCards = computed(() => project.value.techStack !== '' || hasRoles.value)

// The hero's stills: the cover, then the gallery or the sections' images. A project with no still shows its media as the
// grid does: a video, or the frame's grey placeholders.
const visuals = computed<GalleryVisual[]>(() => {
  const p = project.value
  const images = [p.cover, ...(p.layout === 'sections' ? p.sections.map((s) => s.image) : p.gallery)]
  const stills = images.flatMap((image) => (image ? [image] : []))
  const unique = stills.filter((image, i) => stills.findIndex((other) => other.src === image.src) === i)
  if (unique.length) return unique.map((image) => ({key: image.src, src: image.src, srcset: image.srcset, playbackId: null}))
  return tilesOf(p).flatMap((tile, i): GalleryVisual[] => {
    if (tile.kind === 'video') return [{key: `${i}`, src: null, srcset: null, playbackId: tile.video.playbackId}]
    if (tile.kind === 'placeholder') return [{key: `${i}`, src: null, srcset: null, playbackId: null}]
    return []
  })
})

// The pair under the detail cards: the hero video on the right, the project's other videos in a reel on the left. With
// no Hero video set, the first video takes its place. With no video at all, the last gallery image shows, and a project
// with no media shows the frame's grey block.
const videos = computed(() => {
  const p = project.value
  const all = [p.heroVideo, ...p.videos, ...p.sections.map((s) => s.video)].flatMap((video) => (video ? [video] : []))
  return all.filter((video, i) => all.findIndex((other) => other.playbackId === video.playbackId) === i)
})
const heroVideo = computed(() => videos.value[0] ?? null)
const reel = computed(() => videos.value.slice(1))
const still = computed(() => (heroVideo.value ? null : (project.value.gallery.at(-1) ?? null)))
const hasShow = computed(() => !!heroVideo.value || !!still.value || !project.value.cover)

// The three projects that follow this one, wrapping round.
const others = computed(() => {
  const all = projects.value
  return [...all.slice(at + 1), ...all.slice(0, at)].slice(0, 3)
})
const metaOf = (p: Project): string => [/^\d{4}/.exec(p.date)?.[0] ?? '', p.location].filter(Boolean).join(', ')

const briefId = computed(() => `brief-${props.slug}`)

useHead({
  title: computed(() => `${project.value.title} — ${settings.value.ownerShortName}`),
  meta: [{name: 'description', content: computed(() => project.value.synopsis)}],
})

// The stack. The hero and the middle card are sticky: each holds once its foot reaches the foot of the screen (--h is
// its height) while the next card slides over it, and sinks back as it is covered (--cover, from 0 to 1).
const stackEl = ref<HTMLElement | null>(null)
const heroEl = ref<HTMLElement | null>(null)
const sheetEl = ref<HTMLElement | null>(null)
const nextEl = ref<HTMLElement | null>(null)
const stacked = ref(false)
const covered = new Map<HTMLElement, number>()
let lenis: Lenis | null = null
let resizer: ResizeObserver | null = null

function recede(under: HTMLElement, over: HTMLElement): void {
  const box = under.getBoundingClientRect()
  const span = Math.min(box.height, window.innerHeight)
  const cover = span ? gsap.utils.clamp(0, 1, (box.bottom - over.getBoundingClientRect().top) / span) : 0
  const last = covered.get(under) ?? 0
  if (cover === last || (Math.abs(cover - last) < 0.001 && cover > 0 && cover < 1)) return
  covered.set(under, cover)
  under.style.setProperty('--cover', cover.toFixed(3))
  under.classList.toggle('is-covered', cover > 0.999)
}

function tick(time: number): void {
  lenis?.raf(time * 1000)
  if (heroEl.value && sheetEl.value) recede(heroEl.value, sheetEl.value)
  if (sheetEl.value && nextEl.value) recede(sheetEl.value, nextEl.value)
}

// A card that is covered still takes keyboard focus, so scroll it back into view when the keyboard reaches into it.
function reveal(event: FocusEvent): void {
  const card = event.currentTarget as HTMLElement
  const target = event.target as HTMLElement
  if (!stacked.value || (covered.get(card) ?? 0) < 0.2 || !target.matches(':focus-visible')) return
  let top = 0
  if (card === sheetEl.value && stackEl.value && heroEl.value) {
    const inCard = target.getBoundingClientRect().top - card.getBoundingClientRect().top
    top = stackEl.value.getBoundingClientRect().top + window.scrollY + heroEl.value.offsetHeight + inCard - window.innerHeight * 0.4
  }
  if (lenis) lenis.scrollTo(top)
  else window.scrollTo({top})
}

// Visit Site and Work With Nigel: the glass pills' directional hover.
function glass(event: PointerEvent, hot: boolean): void {
  if (event.pointerType === 'mouse') placeGlass(event.currentTarget as HTMLElement, event.clientX, event.clientY, hot)
}

onMounted(() => {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  if (window.matchMedia('(min-width: 900px)').matches) lenis = new Lenis({duration: 1.1, smoothWheel: true})
  resizer = new ResizeObserver((entries) => {
    for (const entry of entries) {
      const card = entry.target as HTMLElement
      card.style.setProperty('--h', `${card.offsetHeight}px`)
    }
    stacked.value = true
  })
  for (const card of [heroEl.value, sheetEl.value]) if (card) resizer.observe(card)
  gsap.ticker.add(tick)
  gsap.ticker.lagSmoothing(0)
})

onBeforeUnmount(() => {
  gsap.ticker.remove(tick)
  resizer?.disconnect()
  lenis?.destroy()
  lenis = null
})
</script>

<template>
  <main class="pp">
    <SiteNav :owner-name="settings.ownerShortName" current="work" />

    <div ref="stackEl" class="pp-stack" :class="{'is-stacked': stacked, 'has-reel': reel.length > 1}">
      <section ref="heroEl" class="pp-layer pp-hero" :aria-label="project.title" @focusin="reveal">
        <div class="pp-face">
          <div class="pp-brief">
            <h1 class="pp-sr">{{ project.title }}</h1>
            <div class="pp-brief-slot">
              <ProjectAccordion :id="briefId" :title="project.title" icon="plus" tone="light">
                <p class="pp-text">{{ project.synopsis }}</p>
              </ProjectAccordion>
            </div>
            <div class="pp-actions">
              <a
                v-if="project.visitUrl"
                class="pp-button pp-button--dark glass-button"
                :href="project.visitUrl"
                target="_blank"
                rel="noopener"
                @pointerenter="glass($event, true)"
                @pointerleave="glass($event, false)"
              >Visit Site →</a>
              <NuxtLink class="pp-button glass-button" to="/contact" @pointerenter="glass($event, true)" @pointerleave="glass($event, false)">
                Work With Nigel
              </NuxtLink>
            </div>
          </div>
          <div class="pp-visual">
            <ProjectGallery :visuals="visuals" :title="project.title" />
          </div>
        </div>
      </section>

      <div ref="sheetEl" class="pp-layer pp-sheet" @focusin="reveal">
        <div class="pp-face">
          <section class="pp-details" aria-labelledby="pp-headline">
            <h2 id="pp-headline" class="pp-headline">{{ headline }}</h2>
            <template v-if="hasCards">
              <div class="pp-cards">
                <ProjectAccordion v-if="project.techStack" id="pp-tech" class="pp-card--tech" title="Tech Stack" icon="layers" tone="dark">
                  <p class="pp-text">{{ project.techStack }}</p>
                </ProjectAccordion>
                <ProjectAccordion v-if="hasRoles" id="pp-roles" class="pp-card--roles" title="Project Roles" icon="plus" tone="dark">
                  <p v-if="project.rolesIntro" class="pp-text">{{ project.rolesIntro }}</p>
                  <ul v-if="roles.length" class="pp-roles">
                    <li v-for="role in roles" :key="role">{{ role }}</li>
                  </ul>
                </ProjectAccordion>
              </div>
            </template>
          </section>
          <div v-if="hasShow" class="pp-show" :class="{'is-single': !reel.length}">
            <div v-if="reel.length" class="pp-panel">
              <ProjectVideoReel :videos="reel" :title="project.title" />
            </div>
            <div class="pp-panel">
              <LiveVideo v-if="heroVideo" :playback-id="heroVideo.playbackId" :title="project.title" />
              <img v-else-if="still" :src="still.src" :srcset="still.srcset" sizes="100vw" :alt="still.alt || project.title" loading="lazy" />
            </div>
          </div>
        </div>
      </div>

      <section ref="nextEl" class="pp-next" aria-label="More projects">
        <p class="pp-brand">Midweight Creative</p>
        <p class="pp-availability">{{ availability }}</p>
        <ul class="pp-next-list">
          <li v-for="other in others" :key="other.id">
            <NuxtLink class="pp-next-card" :to="`/work/${other.slug}`">
              <span class="pp-next-image">
                <img v-if="other.cover" :src="other.cover.src" :srcset="other.cover.srcset" sizes="(min-width: 900px) 33vw, 100vw" alt="" loading="lazy" />
              </span>
              <span class="pp-next-title">{{ other.title }}</span>
              <span class="pp-next-meta">{{ other.categories.join(', ') }}</span>
              <span class="pp-next-meta">{{ metaOf(other) }}</span>
            </NuxtLink>
          </li>
        </ul>
        <p class="pp-copyright">{{ settings.copyright }}</p>
      </section>
    </div>
  </main>
</template>
