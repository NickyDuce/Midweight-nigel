<script setup lang="ts">
import {computed, onBeforeUnmount, onMounted, ref} from 'vue'
import {fetchSiteData} from '../lib/sanity'
import type {Project, Slide} from '../lib/content'
import {fallback} from '../data/fallback'
import {homeProjects} from '../data/home-projects'
import {useNavMenus} from '../composables/useNavMenus'
import {useNavPanel} from '../composables/useNavPanel'
import {initSite} from '../scripts/site'
import {introWillPlay} from '../scripts/intro'
import {useMusicPlayer} from '../composables/useMusicPlayer'

const config = useRuntimeConfig()

// Sanity content when available, otherwise the fallback copy from the Notion page.
const {data: cms} = await useAsyncData('site-data', () =>
  fetchSiteData(String(config.public.sanityProjectId), String(config.public.sanityDataset), String(config.public.sanityApiHost)),
)
const settings = computed(() => cms.value?.settings ?? fallback.settings)
const about = computed(() => cms.value?.about ?? fallback.about)

// Work holds the project list open on hover or click on wide screens. A second click goes to the work page.
// The list opens in the About panel of the desktop shell, and it is the same list as the work page's.
const navigation = ref<HTMLElement | null>(null)
const {workHeld, clickWork, introOpen, onBarClick} = useNavMenus()
const {handlers} = useNavPanel()
const nav = handlers(navigation)

// On a visit that plays the opening sequence, the music waits for the visitor's choice on its hold scene.
const music = useMusicPlayer()
if (import.meta.client && introWillPlay()) music.hold()

useHead({
  title: computed(() => settings.value.ownerShortName),
  // Without scripts the opening plate would stay on screen, so it is hidden.
  noscript: [{innerHTML: '<style>.intro{display:none}</style>'}],
})

// Track order comes from Sanity: home cards and projects merged by their order. Without CMS
// content the track is the intro card and the mock projects.
const slides = computed<Slide[]>(() => {
  if (cms.value?.slides?.length) return cms.value.slides
  return [
    {type: 'card', key: 'intro', card: {id: 'intro', order: 0, kind: 'text', kicker: 'Who I work with', body: about.value.homeIntro}},
    ...homeProjects.map((project) => ({type: 'project' as const, key: project.id, project})),
  ]
})
// The first card holds the WebGL canvas and the #about anchor.
const sceneIndex = computed(() => slides.value.findIndex((slide) => slide.type === 'card'))

// Three copies of the same set make the loop.
const perSet = computed(() => slides.value.length)
const copySets = [true, false, true]

// The phone home is a row of the projects alone, so the intro card is left out of it.
const projectList = computed<Project[]>(() =>
  slides.value.flatMap((slide) => (slide.type === 'project' ? [slide.project] : [])),
)

// Motion and WebGL start after mount, on the client only.
let stopSite: (() => void) | undefined
onMounted(() => {
  stopSite = initSite({onMusic: music.decide, onRelease: music.release})
})
onBeforeUnmount(() => stopSite?.())
</script>

<template>
  <main class="home">
    <!-- Opening sequence in four scenes: the name, three titles, the content, then the music choice. The arc covers it
         into the page. See scripts/intro.ts and scripts/arc-transition.ts. -->
    <div class="intro" data-intro>
      <p class="intro__name" data-intro-name>{{ settings.ownerShortName }}</p>
      <div class="intro__titles">
        <p class="intro__title" data-intro-title>Middle</p>
        <p class="intro__title" data-intro-title>weight</p>
        <p class="intro__title" data-intro-title>creative</p>
      </div>
      <div class="intro__choice" data-intro-choice>
        <div class="intro__toggle" role="group" aria-label="Music player">
          <button type="button" class="intro__button intro__button--on" data-intro-music="on">With Music →</button>
          <button type="button" class="intro__button intro__button--off" data-intro-music="off">No Music</button>
        </div>
      </div>
      <div class="intro__arc" data-arc-scroll-transition data-curve="12"></div>
    </div>

    <header class="site-header" data-animate>
      <nav
        ref="navigation"
        class="site-nav"
        :class="{'is-held': workHeld, 'is-intro-open': introOpen}"
        aria-label="Primary navigation"
        @pointerenter="nav.onPointerenter"
        @pointerleave="nav.onPointerleave"
        @focusin="nav.onFocusin"
        @focusout="nav.onFocusout"
      >
        <SiteBar :owner-name="settings.ownerShortName" @click="onBarClick">
          <NuxtLink to="/about" class="stagger-link"><StaggerText text="About," /></NuxtLink>
          <NuxtLink to="/work" class="nav-work-link stagger-link"><StaggerText text="Work," /></NuxtLink>
          <button
            type="button"
            class="nav-work stagger-link"
            :aria-expanded="workHeld"
            :aria-controls="workHeld ? 'work-panel' : undefined"
            @click="clickWork"
          ><StaggerText text="Work," /></button>
          <NuxtLink to="/contact" class="stagger-link"><StaggerText text="Contact" /></NuxtLink>
        </SiteBar>
      </nav>
    </header>

    <!-- Lenis leaves the wheel to the track on desktop. Below 900 px this track is hidden (home.css). -->
    <div id="work" class="stage" data-stage data-lenis-prevent-wheel>
      <div class="track" data-track :data-per-set="perSet">
        <template v-for="(copy, c) in copySets" :key="c">
          <HomeSlide
            v-for="(slide, i) in slides"
            :key="`${c}-${slide.key}`"
            :index="i"
            :copy="copy"
            :project="slide.type === 'project' ? slide.project : undefined"
            :kicker="slide.type === 'card' ? slide.card.kicker : undefined"
            :heading="slide.type === 'card' ? slide.card.body : undefined"
            :scene="i === sceneIndex"
            :anchor="i === sceneIndex"
          />
        </template>
      </div>

      <nav class="arrows" aria-label="Browse projects">
        <button type="button" class="arrow" data-track-step="-1" aria-label="Previous project">
          <svg width="12" height="10" viewBox="0 0 12 10" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.2">
            <path d="M11 5H1M5 1L1 5l4 4" />
          </svg>
        </button>
        <button type="button" class="arrow" data-track-step="1" aria-label="Next project">
          <svg width="12" height="10" viewBox="0 0 12 10" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.2">
            <path d="M1 5h10M7 1l4 4-4 4" />
          </svg>
        </button>
      </nav>
    </div>

    <!-- The phone home: the projects in a snapping row. The track above is shown on desktop only. -->
    <HomeCarousel
      :projects="projectList"
      :name="settings.ownerFullName || fallback.settings.ownerFullName"
      :availability="settings.availabilityLabel || fallback.settings.availabilityLabel"
    />
  </main>
</template>
