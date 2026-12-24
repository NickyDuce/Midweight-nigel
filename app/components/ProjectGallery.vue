<script setup lang="ts">
import {computed, onMounted, ref, watch} from 'vue'

/*
 * The project visual of the hero: one visual at a time, with the frame's pill of dots at its foot. A tap or click on the
 * visual shows the next one, a horizontal swipe on touch steps either way, and a dot shows its visual. The page scrolls
 * normally over it.
 */
export interface GalleryVisual {
  key: string
  src: string | null
  srcset: string | null
  playbackId: string | null
}

const props = defineProps<{visuals: GalleryVisual[]; title: string}>()

const index = ref(0)
const current = computed(() => props.visuals[index.value] ?? null)

function step(direction: number): void {
  const n = props.visuals.length
  if (n > 1) index.value = (index.value + direction + n) % n
}

// The next visual loads ahead, so a tap fades to a picture and not to the grey behind it.
function preload(): void {
  const next = props.visuals[(index.value + 1) % (props.visuals.length || 1)]
  if (!next?.src) return
  const image = new Image()
  if (next.srcset) {
    image.sizes = '(min-width: 900px) 740px, 100vw'
    image.srcset = next.srcset
  }
  image.src = next.src
}
onMounted(preload)
watch(index, preload)

let start: {x: number; y: number} | null = null
function onDown(event: PointerEvent): void {
  const onDot = (event.target as Element).closest('.pp-dots')
  start = event.button === 0 && !onDot ? {x: event.clientX, y: event.clientY} : null
}
function onUp(event: PointerEvent): void {
  if (!start) return
  const dx = event.clientX - start.x
  const dy = event.clientY - start.y
  start = null
  if (Math.hypot(dx, dy) < 10) step(1)
  else if (event.pointerType !== 'mouse' && Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy)) step(dx < 0 ? 1 : -1)
}
</script>

<template>
  <div class="pp-gallery" :class="{'is-tappable': visuals.length > 1}" @pointerdown="onDown" @pointerup="onUp" @pointercancel="start = null">
    <Transition name="pp-fade">
      <div v-if="current" :key="current.key" class="pp-gallery-visual">
        <img v-if="current.src" :src="current.src" :srcset="current.srcset ?? undefined" sizes="(min-width: 900px) 740px, 100vw" :alt="title" draggable="false" />
        <LiveVideo v-else-if="current.playbackId" :playback-id="current.playbackId" :title="title" />
      </div>
    </Transition>
    <ul v-if="visuals.length > 1" class="pp-dots" aria-label="Visuals">
      <li v-for="(visual, i) in visuals" :key="visual.key">
        <button
          type="button"
          class="pp-dot"
          :class="{'is-active': i === index}"
          :aria-label="`Show visual ${i + 1} of ${visuals.length}`"
          :aria-current="i === index ? 'true' : undefined"
          @click="index = i"
        ></button>
      </li>
    </ul>
  </div>
</template>
