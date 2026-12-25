<script setup lang="ts">
import {computed, onBeforeUnmount, onMounted, ref} from 'vue'
import gsap from 'gsap'
import Lenis from 'lenis'
import {fallback} from '../data/fallback'
import {menuProjects} from '../data/home-projects'
import type {Project} from '../lib/content'
import {tilesOf} from '../lib/project-page'
import {placeGlass} from '../scripts/glass-hover'
import {useTestimonials} from '../composables/useTestimonials'
import {monthYear} from '../lib/content'
import type {GalleryVisual} from './ProjectGallery.vue'

/*
 * A project's page, from the Figma "Project" frame, as a stack of three cards: the split hero (the brief centred on the
 * left, the project visual filling the right), then the details (a column that holds in place on the left while the
 * videos and images scroll by on the right), then the closer, which lists three more projects. Each card holds in place
 * while the next slides over it.
 */
const props = defineProps<{slug: string}>()

const {data: cms} = await useSiteData()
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

// The client quote under the cards: this project's own, or the newest.
const testimonials = useTestimonials(() => cms.value?.testimonials)
const quote = computed(() => testimonials.value.find((t) => t.projectSlug === props.slug) ?? testimonials.value[0] ?? null)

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

// The media column. The wide panel on top plays the project's videos in a reel, the Hero video first; with no video it
// shows the last gallery image. Under it the rest of the images sit two to a row. A project with no media shows the
// frame's grey blocks.
const videos = computed(() => {
  const p = project.value
  const all = [p.heroVideo, ...p.videos, ...p.sections.map((s) => s.video)].flatMap((video) => (video ? [video] : []))
  return all.filter((video, i) => all.findIndex((other) => other.playbackId === video.playbackId) === i)
})
const images = computed(() => {
  const p = project.value
  const all = [...p.gallery, ...p.sections.map((s) => s.image)].flatMap((image) => (image ? [image] : []))
  return all.filter((image, i) => all.findIndex((other) => other.src === image.src) === i)
})
const still = computed(() => (videos.value.length ? null : (images.value.at(-1) ?? project.value.cover)))
const tiles = computed(() => images.value.filter((image) => image.src !== still.value?.src))
const bare = computed(() => !videos.value.length && !images.value.length && !project.value.cover)

// The three projects that follow this one, wrapping round.
const others = computed(() => {
  const all = projects.value
  return [...all.slice(at + 1), ...all.slice(0, at)].slice(0, 3)
})
const yearOf = (p: Project): string => /^\d{4}/.exec(p.date)?.[0] ?? ''
const serviceOf = (p: Project): string => p.projectType || p.role || p.categories.join(', ')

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

function toTop(): void {
  if (lenis) lenis.scrollTo(0)
  else window.scrollTo({top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'})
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

    <div ref="stackEl" class="pp-stack" :class="{'is-stacked': stacked}">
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
          <div class="pp-split">
            <section class="pp-details" aria-labelledby="pp-headline">
              <div class="pp-details-hold">
                <h2 id="pp-headline" class="pp-headline">{{ headline }}</h2>
                <div v-if="hasCards" class="pp-cards">
                  <ProjectAccordion v-if="project.techStack" id="pp-tech" class="pp-card--tech" title="Project Details" icon="layers" tone="dark">
                    <p class="pp-text">{{ project.techStack }}</p>
                  </ProjectAccordion>
                  <ProjectAccordion v-if="hasRoles" id="pp-roles" class="pp-card--roles" title="Project Roles" icon="plus" tone="dark">
                    <p v-if="project.rolesIntro" class="pp-text">{{ project.rolesIntro }}</p>
                    <ul v-if="roles.length" class="pp-roles">
                      <li v-for="role in roles" :key="role">{{ role }}</li>
                    </ul>
                  </ProjectAccordion>
                </div>
                <figure v-if="quote" class="pp-quote">
                  <blockquote>{{ quote.quote }}</blockquote>
                  <figcaption>— {{ quote.name || 'Client' }}<template v-if="monthYear(quote.date)">, posted on: {{ monthYear(quote.date) }}</template></figcaption>
                </figure>
              </div>
            </section>

            <div class="pp-media">
              <div class="pp-panel pp-panel--wide">
                <ProjectVideoReel v-if="videos.length" :videos="videos" :title="project.title" />
                <img v-else-if="still" :src="still.src" :srcset="still.srcset" sizes="(min-width: 900px) 56vw, 100vw" :alt="still.alt || project.title" loading="lazy" />
              </div>
              <template v-if="bare">
                <div v-for="n in 4" :key="n" class="pp-panel"></div>
              </template>
              <div v-for="image in tiles" v-else :key="image.src" class="pp-panel">
                <img :src="image.src" :srcset="image.srcset" sizes="(min-width: 900px) 28vw, 50vw" :alt="image.alt || project.title" loading="lazy" />
              </div>
            </div>
          </div>
        </div>
      </div>

      <section ref="nextEl" class="pp-next" aria-label="More projects">
        <p class="pp-brand">Midweight Creative</p>
        <p class="pp-availability">{{ availability }}</p>
        <div class="pp-table">
          <div class="pp-row pp-row--head" aria-hidden="true">
            <span>Name</span><span>Type</span><span class="pp-col-service">Service</span><span>Year</span>
          </div>
          <ul class="pp-next-list">
            <li v-for="other in others" :key="other.id">
              <NuxtLink class="pp-row pp-next-card" :to="`/work/${other.slug}`">
                <span>{{ other.title }}</span>
                <span>{{ other.categories.join(', ') }}</span>
                <span class="pp-col-service">{{ serviceOf(other) }}</span>
                <span>{{ yearOf(other) }}</span>
              </NuxtLink>
            </li>
          </ul>
        </div>
        <span class="pp-logo" role="img" aria-label="Midweight Creative logo"></span>
        <div class="pp-foot">
          <p class="pp-copyright">{{ settings.copyright }}</p>
          <button type="button" class="pp-top" @click="toTop">Back to top ↑</button>
          <NuxtLink class="pp-journal" to="/journal">View Journal →</NuxtLink>
        </div>
      </section>
    </div>
  </main>
</template>
