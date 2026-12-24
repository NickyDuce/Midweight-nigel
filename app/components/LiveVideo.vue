<script setup lang="ts">
import {nextTick, onBeforeUnmount, onMounted, ref, watch} from 'vue'

/*
 * A video that plays while it is on screen. Its Mux player loads the first time it comes near the screen, and it
 * pauses when it leaves, so a video off screen streams nothing. Reduced motion shows the player's poster frame and
 * never plays. Every video on the page shares one import of the player. `active` false holds it paused (a video of a
 * reel that is not the one showing), and it starts from the beginning when it turns true again.
 */
const props = withDefaults(defineProps<{playbackId: string; title: string; active?: boolean}>(), {active: true})

type Playable = HTMLElement & {play?: () => Promise<void>; pause?: () => void; currentTime?: number}

const root = ref<HTMLElement | null>(null)
const player = ref<Playable | null>(null)
const ready = ref(false)
let observer: IntersectionObserver | null = null
let loading = false
let inView = false
let reduced = false

let muxImport: Promise<unknown> | null = null

/** The one import of the Mux player, shared by every video. A failed import is tried again on the next view. */
function loadMux(): Promise<unknown> {
  muxImport ??= import('@mux/mux-player').catch((error: unknown) => {
    muxImport = null
    throw error
  })
  return muxImport
}

/** Plays while the video is on screen, and pauses when it leaves. */
function apply(): void {
  const element = player.value
  if (!element) return
  if (inView && !reduced && props.active) void element.play?.().catch(() => {})
  else element.pause?.()
}

watch(
  () => props.active,
  (active) => {
    if (active && player.value) player.value.currentTime = 0
    apply()
  },
)

onMounted(() => {
  const el = root.value
  if (!el || typeof IntersectionObserver === 'undefined') return
  reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  observer = new IntersectionObserver(
    async (entries) => {
      inView = entries.some((entry) => entry.isIntersecting)
      if (!ready.value) {
        if (!inView || loading) return
        loading = true
        try {
          await loadMux()
        } catch (error) {
          console.warn('Mux player failed to load. The video stays blank.', error)
          observer?.disconnect()
          return
        }
        ready.value = true
        await nextTick()
      }
      apply()
    },
    {rootMargin: '200px 0px'},
  )
  observer.observe(el)
})

onBeforeUnmount(() => observer?.disconnect())
</script>

<template>
  <div ref="root" class="live-video">
    <mux-player
      v-if="ready"
      ref="player"
      :playback-id="playbackId"
      stream-type="on-demand"
      muted
      loop
      playsinline
      nohotkeys
      :metadata-video-title="title"
      style="--media-object-fit: cover; --controls: none"
    ></mux-player>
  </div>
</template>

<style scoped>
.live-video {
  position: relative;
  display: block;
  width: 100%;
  height: 100%;
  overflow: hidden;
}

/* The player fills its frame and crops like the still image it replaces. Clicks pass through to the tile's link. */
.live-video mux-player {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  pointer-events: none;
  --media-object-fit: cover;
}
</style>
