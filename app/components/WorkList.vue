<script setup lang="ts">
import {computed, onBeforeUnmount, onMounted, ref} from 'vue'
import gsap from 'gsap'
import LiveVideo from './LiveVideo.vue'
import {sortRows} from '../scripts/work-view'
import type {ListRow, SortDir, SortKey} from '../scripts/work-view'

/*
 * The list view of the work page: a table of the projects. The header buttons sort by a column: the first click sorts
 * up, the second down, and the third returns to the site's order. Hovering a row shows the project's hero image beside
 * the cursor, sliding in from the side the pointer came from, and the other rows dim. On a phone (below 900 px) the list
 * shows only its Name and Type columns, with no preview. The page sets the view (ProjectCollection.vue).
 */

const props = defineProps<{rows: ListRow[]}>()
const emit = defineEmits<{open: [event: MouseEvent, slug: string]}>()

// Service and Year are shown on desktop only (work.css): a phone shows Name and Type.
const columns: {key: SortKey; label: string; desktopOnly: boolean}[] = [
  {key: 'name', label: 'Name', desktopOnly: false},
  {key: 'type', label: 'Type', desktopOnly: false},
  {key: 'service', label: 'Service', desktopOnly: true},
  {key: 'year', label: 'Year', desktopOnly: true},
]

const sortKey = ref<SortKey | null>(null)
const sortDir = ref<SortDir>('asc')
const sorted = computed(() => sortRows(props.rows, sortKey.value, sortDir.value))

function sortBy(key: SortKey): void {
  if (sortKey.value !== key) {
    sortKey.value = key
    sortDir.value = 'asc'
  } else if (sortDir.value === 'asc') {
    sortDir.value = 'desc'
  } else {
    sortKey.value = null
  }
}

// The preview follower. It shows the hovered row's visual, and the visual it replaces slides out the other way.
const followerEl = ref<HTMLElement | null>(null)
const active = ref<ListRow | null>(null)
// Near the left edge the label moves to the right of the visual, so it stays on screen.
const flipped = ref(false)
const shown = computed<ListRow[]>(() => (active.value ? [active.value] : []))
const labelIndex = ref(1)
let prevIndex: number | null = null
let firstEntry = true
// Set before each change: where a new visual comes in from, and where the one it replaces leaves to, in percent of its height.
let enterFrom = 100
let leaveTo = -100
let moveX: ((value: number) => unknown) | null = null
let moveY: ((value: number) => unknown) | null = null

/** On a phone there is no preview: a tap is not a hover, so nothing follows the pointer. */
const narrow = (): boolean => window.matchMedia('(max-width: 899px)').matches

/** The pointer entered a row. The rows are numbered in the order they show, for the label. */
function show(row: ListRow, index: number): void {
  if (narrow()) return
  const forward = prevIndex === null || index > prevIndex
  prevIndex = index
  enterFrom = forward ? 100 : -100
  leaveTo = forward ? -100 : 100
  labelIndex.value = index + 1
  active.value = row
}

/** The pointer left a row: its visual slides up and away. A row that is not the one shown does nothing. */
function hide(row: ListRow): void {
  if (active.value?.slug !== row.slug) return
  leaveTo = -100
  active.value = null
}

/** The pointer left the list. The next entry starts again without a slide, as the first one does. */
function clear(): void {
  leaveTo = -100
  active.value = null
  prevIndex = null
  firstEntry = true
}

function enter(el: Element, done: () => void): void {
  if (firstEntry) {
    firstEntry = false
    done()
    return
  }
  gsap.fromTo(el, {yPercent: enterFrom}, {yPercent: 0, duration: 0.5, ease: 'power2.inOut', overwrite: 'auto', onComplete: done})
}

function leave(el: Element, done: () => void): void {
  gsap.to(el, {yPercent: leaveTo, duration: 0.5, ease: 'power2.inOut', overwrite: 'auto', onComplete: done})
}

function onMove(event: MouseEvent): void {
  moveX?.(event.clientX)
  moveY?.(event.clientY)
  const next = event.clientX < 280
  if (flipped.value !== next) flipped.value = next
}

onMounted(() => {
  const el = followerEl.value
  if (el) {
    gsap.set(el, {xPercent: -50, yPercent: -50})
    moveX = gsap.quickTo(el, 'x', {duration: 0.6, ease: 'power3'})
    moveY = gsap.quickTo(el, 'y', {duration: 0.6, ease: 'power3'})
  }
  window.addEventListener('mousemove', onMove)
})

onBeforeUnmount(() => {
  window.removeEventListener('mousemove', onMove)
  if (followerEl.value) gsap.killTweensOf(followerEl.value)
})
</script>

<template>
  <section id="worklist" class="view-list" aria-label="Projects">
    <div id="wlDoc" class="wl-doc">
      <div class="wl-head">
        <button
          v-for="column in columns"
          :key="column.key"
          type="button"
          class="wl-head-button"
          :class="{'is-active': sortKey === column.key, 'wl-desktop-only': column.desktopOnly}"
          :data-key="column.key"
          @click="sortBy(column.key)"
        >
          {{ column.label }}
        </button>
      </div>
      <ul class="wl-rows" @mouseleave="clear">
        <li
          v-for="(row, index) in sorted"
          :key="row.slug"
          class="wl-row"
          @mouseenter="show(row, index)"
          @mouseleave="hide(row)"
        >
          <a class="wl-row-link" :href="`/work/${row.slug}`" @click="emit('open', $event, row.slug)">
            <span class="wl-cell">{{ row.title }}</span>
            <span class="wl-cell">{{ row.type }}</span>
            <span class="wl-cell wl-desktop-only">{{ row.service }}</span>
            <span class="wl-cell wl-desktop-only">{{ row.year }}</span>
          </a>
        </li>
      </ul>
    </div>

    <!-- inert: the preview, and the video inside it, never take the pointer. A video's shadow parts ignore pointer-events: none,
         so without this the preview would cover the row under the cursor and make the hover flicker. -->
    <div ref="followerEl" class="wl-follower" :class="{'is-on': !!active, 'is-flipped': flipped}" aria-hidden="true" inert>
      <div class="wl-follower-inner">
        <TransitionGroup tag="div" class="wl-follower-stack" :css="false" @enter="enter" @leave="leave">
          <div v-for="item in shown" :key="item.slug" class="wl-follower-visual">
            <LiveVideo v-if="item.visual.kind === 'video'" :playback-id="item.visual.playbackId" :title="item.title" />
            <img v-else-if="item.visual.kind === 'image'" :src="item.visual.src" :srcset="item.visual.srcset" sizes="300px" alt="" />
          </div>
        </TransitionGroup>
      </div>
      <p class="wl-follower-label">Open {{ labelIndex }}/{{ rows.length }}</p>
    </div>
  </section>
</template>
