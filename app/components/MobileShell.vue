<script setup lang="ts">
import {computed, onMounted, watch} from 'vue'
import type {Track} from '../lib/content'
import type {fallback} from '../data/fallback'
import {useMusicPlayer} from '../composables/useMusicPlayer'

// The shell below 900 px (mobile.css). There is no core bar. The wordmark sits at the top left, Lets Connect at the top
// right, and the Menu at the bottom right. The Menu is the same kind of menu as Site Controls on desktop: it opens a
// stack of Work, About, Journal and Playing over its pill, with the same motion. Lets Connect is the same menu as on
// desktop, and holds the way to Contact. There is no About panel. Both menus stay fixed on every page.
const props = defineProps<{
  settings: Pick<typeof fallback.settings, 'ownerShortName' | 'email' | 'copyright' | 'instagramHandle'>
  tracks: Track[]
}>()

const MOBILE = '(max-width: 899px)'
// The Figma art, bound from script so the build does not resolve the paths (the plus file's name has a space).
const DIVIDER = '/graphics/mobile/dvider.svg'

const route = useRoute()

// The music player's state is shared with the desktop player, so setting the tracks again is harmless.
const {state, track, toggle, setTracks} = useMusicPlayer()
onMounted(() => setTracks(props.tracks))
watch(
  () => props.tracks,
  (tracks) => setTracks(tracks),
)

// Home, Work, About, Journal, then Playing, from the toggle outward: the first item sits nearest the Menu pill.
const menuItems = [{width: 124}, {width: 124}, {width: 124}, {width: 124}, {width: 124}]

// The item of the current page, which the circle rests beside and which takes the blue while the menu is open. A trailing
// slash on the path (/about/) is the same page as /about.
const currentRow = computed<number | null>(() => {
  const path = route.path.length > 1 ? route.path.replace(/\/+$/, '') : route.path
  if (path === '/') return 0
  if (path === '/work' || path.startsWith('/work/')) return 1
  if (path === '/about') return 2
  if (path === '/journal') return 3
  return null
})

// On a project page and on Contact the content scrolls under the wordmark and the footer, so the shell backs both
// (mobile.css). Contact is white to its foot, so its bottom band is white.
const onProject = computed(() => /^\/work\/[^/]+/.test(route.path))
const onContact = computed(() => route.path.replace(/\/+$/, '') === '/contact')

// Playing: the track that is loaded, or the first track from Sanity before the player has loaded one.
const shown = computed(() => track.value ?? props.tracks[0] ?? null)
const hasTracks = computed(() => props.tracks.length > 0)

const playingLabel = computed(() => {
  if (!shown.value) return 'No tracks yet'
  if (state.value.error) return 'Can’t play this track'
  return state.value.muted ? `Muted · ${shown.value.title}` : shown.value.title
})

const playLabel = computed(() => {
  if (!shown.value) return 'No tracks yet'
  if (state.value.muted) return `Turn sound on: ${shown.value.title}`
  return state.value.playing ? `Pause ${shown.value.title}` : `Play ${shown.value.title}`
})

// The cover shown for a track that has no cover image in Sanity.
const fallbackCover = '/music/cover-fallback.png'
</script>

<template>
  <div class="mshell" :class="{'has-backing': onProject || onContact, 'is-white': onContact}">
    <p class="mshell-wordmark"><span>Nigel</span><span>T.W</span></p>

    <ConnectMenu :settings="settings" :media="MOBILE" :bridge="false" />

    <DockMenu
      name="controls"
      label="Menu"
      direction="up"
      :items="menuItems"
      :media="MOBILE"
      :rest-row="currentRow"
      :bridge="false"
    >
      <template #item="{index}">
        <NuxtLink
          v-if="index === 0"
          to="/"
          class="dock__link"
          :class="{'is-current': currentRow === 0}"
          :aria-current="currentRow === 0 ? 'page' : undefined"
        >
          Home
        </NuxtLink>
        <NuxtLink
          v-else-if="index === 1"
          to="/work"
          class="dock__link"
          :class="{'is-current': currentRow === 1}"
          :aria-current="currentRow === 1 ? 'page' : undefined"
        >
          Work
        </NuxtLink>
        <NuxtLink
          v-else-if="index === 2"
          to="/about"
          class="dock__link"
          :class="{'is-current': currentRow === 2}"
          :aria-current="currentRow === 2 ? 'page' : undefined"
        >
          About
        </NuxtLink>
        <NuxtLink
          v-else-if="index === 3"
          to="/journal"
          class="dock__link"
          :class="{'is-current': currentRow === 3}"
          :aria-current="currentRow === 3 ? 'page' : undefined"
        >
          Journal
        </NuxtLink>
        <button
          v-else
          type="button"
          class="dock__link mshell-playing"
          :disabled="!hasTracks"
          :aria-label="playLabel"
          @click="toggle"
        >
          <span class="mshell-title">{{ playingLabel }}</span>
        </button>
      </template>

      <!-- The Playing cover, in the circle's column beside its row. -->
      <span class="mshell-cover" aria-hidden="true">
        <img :src="shown?.cover?.src ?? fallbackCover" :srcset="shown?.cover?.srcset" sizes="36px" alt="" />
      </span>
    </DockMenu>

    <img class="mshell-divider" :src="DIVIDER" alt="" width="393" height="1" />

    <!-- The footer under the divider: the brand line, then the copyright from Sanity. -->
    <div class="mshell-footer">
      <p class="mshell-footer__brand">Midweight Creative</p>
      <p class="mshell-footer__copy">{{ settings.copyright }}</p>
    </div>
  </div>
</template>
