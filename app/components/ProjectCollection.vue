<script setup lang="ts">
import {computed, nextTick, onBeforeUnmount, onMounted, ref} from 'vue'
import gsap from 'gsap'
import Lenis from 'lenis'
import {fetchSiteData} from '../lib/sanity'
import {fallback} from '../data/fallback'
import {menuProjects} from '../data/home-projects'
import type {Project} from '../lib/content'
import {tilesOf} from '../lib/project-page'
import {useDock} from '../composables/useDock'
import type {ListRow, ListVisual, WorkView} from '../scripts/work-view'

/*
 * The work page, as in the Figma frame. Every visual of every project is one tile in a grid of six
 * columns on desktop. The columns take the widths the frame gives them (work.css), and the tiles in a
 * row share a top edge. A tile links to its project's page (ProjectPage.vue).
 */

const config = useRuntimeConfig()

// Same key as the home page, so the two pages share one fetch when the client moves between them.
const {data: cms} = await useAsyncData('site-data', () =>
  fetchSiteData(String(config.public.sanityProjectId), String(config.public.sanityDataset), String(config.public.sanityApiHost)),
)

const settings = computed(() => cms.value?.settings ?? fallback.settings)
const about = computed(() => cms.value?.about ?? fallback.about)
const projects = computed(() => menuProjects(cms.value?.projects))

useHead({
  title: computed(() => `Work — ${settings.value.ownerShortName}`),
  meta: [{name: 'description', content: computed(() => about.value.intro)}],
})

/** One tile on the grid: a single visual of a project, with the aspect ratio its height follows. */
interface GridTile {
  key: string
  slug: string
  title: string
  src: string | null
  srcset: string | null
  playbackId: string | null
  aspect: number
}

const ratioOf = (width: number, height: number): number => (width > 0 && height > 0 ? width / height : 1)

// Every visual of every project takes one column. Text sections are not visuals, so they are left out.
// A video shows a live player, at the 16:9 of a video. A project with no media shows grey placeholders.
const gridTiles = computed<GridTile[]>(() =>
  projects.value.flatMap((project) =>
    tilesOf(project).flatMap((tile, index): GridTile[] => {
      const base = {key: `${project.slug}-${index}`, slug: project.slug, title: project.title}
      if (tile.kind === 'image') {
        return [{...base, src: tile.image.src, srcset: tile.image.srcset, playbackId: null, aspect: ratioOf(tile.image.width, tile.image.height)}]
      }
      if (tile.kind === 'video') {
        return [{...base, src: null, srcset: null, playbackId: tile.video.playbackId, aspect: 16 / 9}]
      }
      if (tile.kind === 'placeholder') return [{...base, src: null, srcset: null, playbackId: null, aspect: tile.ratio}]
      return []
    }),
  ),
)

// The two views: the grid of visuals, and the list of projects as a table (WorkList.vue). Both show on every width.
const view = ref<WorkView>('grid')
const mainEl = ref<HTMLElement | null>(null)
const heading = computed(() => cms.value?.about?.heading || fallback.aboutPage.heading)

const yearOf = (date: string): string => /^(\d{4})/.exec(date.trim())?.[1] ?? ''

/**
 * The visual a row's cursor preview shows: the project's hero (its cover, as the home track shows it). A project
 * with no cover falls back to its first visual: its video when it starts with one, otherwise its still.
 */
function previewOf(project: Project): ListVisual {
  if (project.cover) return {kind: 'image', src: project.cover.src, srcset: project.cover.srcset}
  for (const tile of tilesOf(project)) {
    if (tile.kind === 'image') return {kind: 'image', src: tile.image.src, srcset: tile.image.srcset}
    if (tile.kind === 'video') return {kind: 'video', playbackId: tile.video.playbackId}
    if (tile.kind === 'placeholder') return {kind: 'placeholder'}
  }
  return {kind: 'placeholder'}
}

// One row per project: the table's four cells, and the hero (or first visual) for the preview. Type and Service fall back to the
// categories when a project has no type or role.
const listRows = computed<ListRow[]>(() =>
  projects.value.map((project) => {
    const categories = project.categories.join(' / ')
    return {
      slug: project.slug,
      title: project.title,
      type: project.projectType || categories,
      service: project.role || categories,
      year: yearOf(project.date),
      date: project.date,
      visual: previewOf(project),
    }
  }),
)

let lenis: Lenis | null = null
const tick = (time: number) => lenis?.raf(time * 1000)

const {interacting} = useDock()

const reduced = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const narrow = (): boolean => window.matchMedia('(max-width: 899px)').matches

/** A plain click on a tile or a row moves to the project's page without reloading the site. */
function onTileClick(event: MouseEvent, slug: string): void {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  event.preventDefault()
  void navigateTo(`/work/${slug}`)
}

// A switch fades, so a second click waits for it.
let switching = false

/** The items of one view that a switch fades: the grid's tiles, or the list's rows. */
function itemsOf(which: WorkView): HTMLElement[] {
  return Array.from(mainEl.value?.querySelectorAll<HTMLElement>(which === 'grid' ? '.work-grid .work-tile' : '.wl-row') ?? [])
}

/** Switches the view: the current view's items fade out, the view changes, and the new view's items fade in. */
async function setView(next: WorkView): Promise<void> {
  if (next === view.value || switching) return
  if (reduced()) {
    view.value = next
    await nextTick()
    lenis?.resize()
    return
  }

  switching = true
  try {
    const leaving = itemsOf(view.value)
    await gsap.to(leaving, {opacity: 0, duration: 0.2, ease: 'power1.out'}).then()

    view.value = next
    await nextTick()
    gsap.set(leaving, {clearProps: 'opacity'})

    const arriving = itemsOf(next)
    gsap.set(arriving, {opacity: 0})
    await gsap.to(arriving, {opacity: 1, duration: 0.35, ease: 'power1.out', stagger: {amount: 0.2}}).then()
    gsap.set(arriving, {clearProps: 'opacity'})
    lenis?.resize()
  } finally {
    switching = false
  }
}

onMounted(() => {
  if (!reduced() && !narrow()) {
    lenis = new Lenis({duration: 1.1, smoothWheel: true})
    gsap.ticker.add(tick)
    gsap.ticker.lagSmoothing(0)
  }
})

onBeforeUnmount(() => {
  gsap.ticker.remove(tick)
  lenis?.destroy()
  lenis = null
})
</script>

<template>
  <main ref="mainEl" class="work" :class="{'is-list': view === 'list'}">
    <!-- The veil for this page. It sits under the navigation and the music player, which stay sharp. -->
    <div class="work-veil" :class="{'is-shown': interacting}" aria-hidden="true"></div>
    <SiteNav :owner-name="settings.ownerShortName" current="work" />

    <!-- The heading and the view toggle, in the space above the grid and the list. On a phone they sit in the page flow (work.css). -->
    <div class="work-intro">
      <h1 class="work-heading">{{ heading }}</h1>
      <WorkViewToggle :view="view" @select="setView" />
    </div>

    <WaveColumns :tiles="gridTiles" @open="onTileClick" />
    <WorkList :rows="listRows" @open="onTileClick" />
  </main>
</template>
