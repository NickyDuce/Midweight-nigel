<script setup lang="ts">
import {computed, onMounted, watch} from 'vue'
import type {Track} from '../lib/content'
import {useMusicPlayer} from '../composables/useMusicPlayer'

// The music player, in the Site Controls pill of the desktop shell (DockMenu.vue, dock.css). The pill is the dock's
// item; this is what sits in it: the cover, which plays and pauses, and the title and artist running as a loop.
const props = defineProps<{tracks: Track[]}>()

const {state, track, toggle, setTracks} = useMusicPlayer()

onMounted(() => setTracks(props.tracks))
watch(
  () => props.tracks,
  (tracks) => setTracks(tracks),
)

// The design's thumbnail, shown for a track that has no cover image in Sanity.
const fallbackCover = '/music/cover-fallback.png'

// Before the player has loaded a track, the first track from Sanity shows, so the first paint is never empty.
const shown = computed<Track | null>(() => track.value ?? props.tracks[0] ?? null)
const hasTracks = computed(() => props.tracks.length > 0)

const titleText = computed(() => {
  if (!shown.value) return 'No tracks yet'
  if (state.value.error) return 'Can’t play this track'
  return shown.value.artist ? `${shown.value.title} · ${shown.value.artist}` : shown.value.title
})

// The loop runs at a steady pace: a longer title takes longer to pass.
const marqueeStyle = computed(() => ({'--marquee-duration': `${Math.max(6, titleText.value.length / 4.5)}s`}))

const coverLabel = computed(() => {
  if (!shown.value) return 'No tracks yet'
  if (state.value.muted) return `Turn sound on: ${shown.value.title}`
  return state.value.playing ? `Pause ${shown.value.title}` : `Play ${shown.value.title}`
})

// Sound the visitor can hear: the player shows as playing only then.
const audible = computed(() => state.value.playing && !state.value.muted)

const fullTitle = computed(() => (shown.value ? titleText.value : undefined))
</script>

<template>
  <div class="player" :class="{'is-playing': audible, 'is-empty': !hasTracks, 'is-muted': hasTracks && state.muted}" :title="fullTitle">
    <button type="button" class="player-cover" :disabled="!hasTracks" :aria-label="coverLabel" @click="toggle">
      <span class="player-wash" aria-hidden="true"></span>
      <img
        class="player-art"
        :src="shown?.cover?.src ?? fallbackCover"
        :srcset="shown?.cover?.srcset"
        sizes="24px"
        alt=""
      />
      <svg class="player-glyph" viewBox="0 0 12 12" aria-hidden="true" focusable="false">
        <path v-if="audible" d="M2 1h3v10H2zM7 1h3v10H7z" />
        <path v-else-if="state.muted" d="M1 4h2.2L6 1.5v9L3.2 8H1zM7.4 4.4l.8-.8L9.5 4.9l1.3-1.3.8.8L10.3 6l1.3 1.6-.8.8L9.5 7.1 8.2 8.4l-.8-.8L8.7 6z" />
        <path v-else d="M2.5 1 11 6l-8.5 5z" />
      </svg>
    </button>
    <div class="player-marquee" :class="{'is-static': !hasTracks}" :style="marqueeStyle">
      <div class="player-track">
        <span class="player-copy">{{ titleText }}</span>
        <span class="player-copy" aria-hidden="true">{{ titleText }}</span>
      </div>
    </div>
  </div>
</template>
