<script setup lang="ts">
import {computed, nextTick, onBeforeUnmount, onMounted, ref, watch} from 'vue'
import gsap from 'gsap'
import Lenis from 'lenis'
import {fetchSiteData} from '../lib/sanity'
import {fallback} from '../data/fallback'
import {menuProjects} from '../data/home-projects'
import type {Project} from '../lib/content'
import {completedLabel, tilesOf} from '../lib/project-page'
import type {DetailPill} from '../lib/project-page'
import {useDock} from '../composables/useDock'
import type {ListRow, ListVisual, WorkView} from '../scripts/work-view'

/*
 * The work page, as in the Figma frame. Every visual of every project is one tile in a grid of six
 * columns on desktop. The columns take the widths the frame gives them (work.css), and the tiles in a
 * row share a top edge. A tile links to its project. Opening a project fades its view in over the grid,
 * and closing fades it out. /work/<slug> opens that project straight away. Moves between the grid and a
 * project change the URL with the history API, so the page never reloads.
 */

const props = defineProps<{slug?: string}>()

const config = useRuntimeConfig()

// Same key as the home page, so the two pages share one fetch when the client moves between them.
const {data: cms} = await useAsyncData('site-data', () =>
  fetchSiteData(String(config.public.sanityProjectId), String(config.public.sanityDataset), String(config.public.sanityApiHost)),
)

const settings = computed(() => cms.value?.settings ?? fallback.settings)
const about = computed(() => cms.value?.about ?? fallback.about)
const projects = computed(() => menuProjects(cms.value?.projects))

if (props.slug !== undefined && !projects.value.some((p) => p.slug === props.slug)) {
  throw createError({statusCode: 404, statusMessage: 'Project not found', fatal: true})
}

// The open project, or null on the grid. It starts from the route and then follows the moves on this page.
const openSlug = ref<string | null>(props.slug ?? null)
const currentIndex = computed(() => projects.value.findIndex((p) => p.slug === openSlug.value))
const current = computed<Project | null>(() => (currentIndex.value >= 0 ? (projects.value[currentIndex.value] as Project) : null))
// The user's plus icon, shown on a circle at the head of the project card.
const plusIcon = '/graphics/plus-rest.svg'

// The project card is an accordion: closed it shows the title row, and open it shows the synopsis too. It starts
// closed for each project.
const detailOpen = ref(false)
watch(
  () => current.value?.slug,
  () => {
    detailOpen.value = false
  },
)

// The accordion card on a phone: the card itself, its title row and its synopsis, which the timeline below moves.
const sideEl = ref<HTMLElement | null>(null)
const headEl = ref<HTMLElement | null>(null)
const synopsisEl = ref<HTMLElement | null>(null)
/** The least height of the open card, in px. A longer synopsis opens the card taller, so nothing is cut off. */
const OPEN_HEIGHT = 232
let cardTimeline: gsap.core.Timeline | null = null

/** The open card's height with its synopsis showing: measured with the card at auto, then left for the timeline to set. */
function openHeight(side: HTMLElement): number {
  gsap.set(side, {height: 'auto'})
  return Math.max(OPEN_HEIGHT, side.offsetHeight)
}

/**
 * The card's open and close on a phone. It drops from its title row to the open height, scaling up from its top as it goes,
 * and the synopsis fades in. Closing runs the drop back. A wide screen keeps the card's own CSS, and reduced motion sets
 * the height at once.
 */
function animateCard(open: boolean): void {
  const side = sideEl.value
  if (!side) return
  cardTimeline?.kill()
  cardTimeline = null
  if (!narrow()) {
    gsap.set(side, {clearProps: 'height,transform'})
    return
  }
  if (reduced()) {
    if (open) gsap.set(side, {height: openHeight(side)})
    else gsap.set(side, {clearProps: 'height,transform'})
    return
  }
  const rest = headEl.value?.offsetHeight ?? 44
  const timeline = gsap.timeline()
  if (open) {
    const target = openHeight(side)
    timeline.fromTo(
      side,
      {height: rest, scale: 0.96},
      {height: target, scale: 1, duration: 0.6, ease: 'slideshow-wipe'},
    )
    if (synopsisEl.value) {
      timeline.fromTo(
        synopsisEl.value,
        {autoAlpha: 0, y: -8},
        {autoAlpha: 1, y: 0, duration: 0.4, ease: 'power2.out'},
        0.25,
      )
    }
  } else {
    timeline.to(side, {
      height: rest,
      scale: 0.96,
      duration: 0.5,
      ease: 'slideshow-wipe',
      onComplete: () => gsap.set(side, {clearProps: 'height,transform'}),
    })
  }
  cardTimeline = timeline
}

// After Vue has applied the card's open class, so the synopsis is showing when the open height is measured.
watch(detailOpen, (open) => animateCard(open), {flush: 'post'})

// Crossing the phone breakpoint re-fits the card at once, with no drop: open on a phone it keeps its open height, and
// anywhere else it goes back to its own CSS, so no inline height is left behind on a wide screen.
function refitCard(): void {
  const side = sideEl.value
  if (!side) return
  cardTimeline?.kill()
  cardTimeline = null
  if (detailOpen.value && narrow()) gsap.set(side, {height: openHeight(side)})
  else gsap.set(side, {clearProps: 'height,transform'})
}
const phoneQuery = typeof window === 'undefined' ? null : window.matchMedia('(max-width: 899px)')
phoneQuery?.addEventListener('change', refitCard)

// The detail pills on the open project's image, in the frame's order: type, role, visit link, completion.
// A pill with no value is left out, and so is the visit pill when the project has no link.
const details = computed<DetailPill[]>(() => {
  const project = current.value
  if (!project) return []
  const pills: DetailPill[] = [
    {text: project.projectType || project.categories.join(' / ')},
    {text: project.role},
    ...(project.visitUrl ? [{text: 'Visit Site →', href: project.visitUrl}] : []),
    {text: completedLabel(project.date)},
  ]
  return pills.filter((pill) => pill.text.trim() !== '')
})

useHead({
  title: computed(() =>
    current.value ? `${current.value.title} — ${settings.value.ownerShortName}` : `Work — ${settings.value.ownerShortName}`,
  ),
  meta: [{name: 'description', content: computed(() => current.value?.synopsis || about.value.intro)}],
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

// The open project's visuals, in grid order, for the viewer.
const openVisuals = computed(() =>
  gridTiles.value.filter((tile) => tile.slug === openSlug.value).map((tile) => ({key: tile.key, src: tile.src, srcset: tile.srcset, playbackId: tile.playbackId, title: tile.title})),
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
// The timeline that is moving the open project in or out, so a new move can stop it.
let motion: gsap.core.Timeline | null = null
const tick = (time: number) => lenis?.raf(time * 1000)

const {interacting} = useDock()

const panelEl = ref<HTMLElement | null>(null)
// The open project's viewer, so the wheel can step through its visuals.
const viewer = ref<{step: (direction: number, speed?: number) => void} | null>(null)

const reduced = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Below 900 px the project sits in the page flow, as on the project page, so the page scrolls and nothing fades. */
const narrow = (): boolean => window.matchMedia('(max-width: 899px)').matches

/** The grid's scroll position, kept while a project is open on a narrow screen. */
let savedScroll = 0

/**
 * Stops or starts the page scroll. The grid's smooth scroll stops while a project is open. On a phone the open project
 * scrolls in its own track (ProjectViewer.vue), so the page itself stays still.
 */
function lock(on: boolean): void {
  document.documentElement.classList.toggle('work-locked', on)
  if (on) lenis?.stop()
  else lenis?.start()
}

/** Records the grid or a project in the URL, keeping the router's own history state. */
function syncUrl(slug: string | null): void {
  const url = slug ? `/work/${slug}` : '/work'
  if (window.location.pathname !== url) window.history.pushState(window.history.state, '', url)
}

/** Sets the grid or a project with no movement. Used for direct loads, history moves and reduced motion. */
function showInstant(slug: string | null): void {
  motion?.kill()
  motion = null
  const prev = openSlug.value
  openSlug.value = slug
  lock(!!slug)
  if (narrow()) {
    if (slug && prev === null) savedScroll = window.scrollY
    if (slug && slug !== prev) window.scrollTo(0, 0)
    // The grid returns on the next render, so the page is tall enough to restore its place only after that.
    if (!slug && prev !== null) void nextTick(() => window.scrollTo(0, savedScroll))
  }
}

async function openProject(slug: string): Promise<void> {
  if (openSlug.value === slug) return
  if (reduced() || narrow() || openSlug.value) {
    showInstant(slug)
    syncUrl(slug)
    return
  }

  lock(true)
  syncUrl(slug)
  openSlug.value = slug
  await nextTick()

  const panel = panelEl.value
  if (!panel) {
    showInstant(slug)
    return
  }

  motion?.kill()
  const copy = panel.querySelectorAll('.project-side > *')
  const tl: gsap.core.Timeline = gsap.timeline({
    onComplete: () => {
      if (motion === tl) motion = null
    },
  })
  motion = tl
  tl.fromTo(panel, {opacity: 0}, {opacity: 1, duration: 0.45, ease: 'power2.out'}).from(
    copy,
    {y: 24, opacity: 0, duration: 0.5, ease: 'power2.out', stagger: 0.05},
    '<0.1',
  )
}

async function closeProject(): Promise<void> {
  if (!openSlug.value) return
  const panel = panelEl.value
  syncUrl(null)
  if (!panel || reduced() || narrow()) {
    showInstant(null)
    return
  }

  motion?.kill()
  const tl: gsap.core.Timeline = gsap.timeline({
    onComplete: () => {
      if (motion === tl) finishClose()
    },
  })
  motion = tl
  tl.to(panel, {opacity: 0, duration: 0.3, ease: 'power2.in'})
}

/** Ends a close: the grid shows again, and the project view leaves the DOM. */
function finishClose(): void {
  motion = null
  openSlug.value = null
  lock(false)
}

function onTileClick(event: MouseEvent, slug: string): void {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  event.preventDefault()
  void openProject(slug)
}

/** Back and forward between the grid and a project. These moves are instant. */
function onPopState(): void {
  const match = /^\/work\/([^/]+)\/?$/.exec(window.location.pathname)
  const slug = match?.[1] ? decodeURIComponent(match[1]) : null
  if (slug && projects.value.some((p) => p.slug === slug)) {
    if (openSlug.value !== slug) showInstant(slug)
  } else if (openSlug.value) {
    showInstant(null)
  }
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape' && openSlug.value) void closeProject()
}

// The wheel steps through the open project's visuals on a wide screen, as the page does not scroll there. A gesture
// moves one visual: a step needs a pause of 120 ms in the wheel, so a trackpad's momentum does not run on through
// several visuals, and steps are at least 400 ms apart. The size of the wheel movement sets how fast the next visual comes in.
let lastWheel = 0
let lastStep = 0
function onPanelWheel(event: WheelEvent): void {
  if (narrow() || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return
  event.preventDefault()
  const now = performance.now()
  const newGesture = now - lastWheel > 120
  lastWheel = now
  if (newGesture && now - lastStep > 400) {
    lastStep = now
    viewer.value?.step(event.deltaY > 0 ? 1 : -1, Math.min(Math.abs(event.deltaY) / 100, 1))
  }
}

// A switch fades, so a second click waits for it.
let switching = false

/** The items of one view that a switch fades: the grid's tiles, or the list's rows. */
function itemsOf(which: WorkView): HTMLElement[] {
  return Array.from(mainEl.value?.querySelectorAll<HTMLElement>(which === 'grid' ? '.work-grid .work-tile' : '.wl-row') ?? [])
}

/**
 * Switches the view: the current view's items fade out, the view changes, and the new view's items fade in. While a
 * project is open, the view does not change.
 */
async function setView(next: WorkView): Promise<void> {
  if (next === view.value || switching || openSlug.value) return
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
  window.addEventListener('popstate', onPopState)
  window.addEventListener('keydown', onKeydown)

  if (!reduced() && !narrow()) {
    lenis = new Lenis({duration: 1.1, smoothWheel: true})
    gsap.ticker.add(tick)
    gsap.ticker.lagSmoothing(0)
  }

  if (openSlug.value) lock(true)
})

onBeforeUnmount(() => {
  window.removeEventListener('popstate', onPopState)
  window.removeEventListener('keydown', onKeydown)
  motion?.kill()
  motion = null
  cardTimeline?.kill()
  cardTimeline = null
  phoneQuery?.removeEventListener('change', refitCard)
  gsap.ticker.remove(tick)
  lenis?.destroy()
  lenis = null
  document.documentElement.classList.remove('work-locked')
})
</script>

<template>
  <main ref="mainEl" class="work" :class="{'is-open': !!current, 'is-list': view === 'list'}">
    <!-- The veil for this page. It sits under the navigation and the music player, which stay sharp. -->
    <div class="work-veil" :class="{'is-shown': interacting}" aria-hidden="true"></div>
    <SiteNav :owner-name="settings.ownerShortName" current="work" />

    <!-- The heading and the view toggle, in the space above the grid and the list. On a phone they sit in the page flow (work.css). -->
    <div class="work-intro">
      <h1 v-if="!current" class="work-heading">{{ heading }}</h1>
      <WorkViewToggle :view="view" @select="setView" />
    </div>

    <WaveColumns :tiles="gridTiles" @open="onTileClick" />
    <WorkList :rows="listRows" @open="onTileClick" />

    <section v-if="current" ref="panelEl" class="project work-open" :aria-label="current.title" @wheel="onPanelWheel">
      <div ref="sideEl" class="project-side" :class="{'is-open': detailOpen}">
        <div class="project-card" aria-hidden="true"></div>
        <h1 ref="headEl" class="project-heading">
          <button
            type="button"
            class="project-head"
            :aria-expanded="detailOpen"
            aria-controls="project-detail"
            @click="detailOpen = !detailOpen"
          >
            <span class="project-plus" aria-hidden="true"><img :src="plusIcon" alt="" width="14" height="14" /></span>
            <span class="project-title">{{ current.title }}</span>
          </button>
        </h1>
        <p v-if="current.synopsis" ref="synopsisEl" id="project-detail" class="project-synopsis">{{ current.synopsis }}</p>
      </div>

      <!-- Keyed on the project so moving to another project starts at its first visual. -->
      <ProjectViewer ref="viewer" :key="current.slug" :visuals="openVisuals" :details="details" :lifted="detailOpen" />

    </section>
  </main>
</template>
