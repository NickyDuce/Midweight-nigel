<script setup lang="ts">
import {computed, onBeforeUnmount, onMounted, ref} from 'vue'
import type {JournalPost, JournalVisual} from '../lib/content'
import LiquidCarousel from './LiquidCarousel.vue'

/*
 * One Journal post over a frost: its hero image and media in the liquid glass carousel, and the Journal Notes card
 * with the title and description at the foot on the left. The card's +, a click on empty space or Escape close it.
 */
const props = defineProps<{post: JournalPost}>()
const emit = defineEmits<{close: []}>()

const visuals = computed<JournalVisual[]>(() => [{kind: 'image', image: props.post.hero}, ...props.post.media])

const carousel = ref<InstanceType<typeof LiquidCarousel> | null>(null)
const closer = ref<HTMLButtonElement | null>(null)
function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') emit('close')
  else if (event.key === 'ArrowRight') carousel.value?.step(1)
  else if (event.key === 'ArrowLeft') carousel.value?.step(-1)
}
onMounted(() => {
  window.addEventListener('keydown', onKeydown)
  closer.value?.focus({preventScroll: true})
})
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
  <div class="journal-post" role="dialog" :aria-label="post.title" @click.self="emit('close')">
    <LiquidCarousel :key="post.id" ref="carousel" :visuals="visuals" :title="post.title" @blank="emit('close')" />

    <article class="journal-notes">
      <header class="journal-notes__head">
        <button ref="closer" type="button" class="journal-notes__close" aria-label="Close" @click="emit('close')">
          <GlyphIcon name="plus" />
        </button>
        <h2>Journal Notes</h2>
      </header>
      <div class="journal-notes__body">
        <p class="journal-notes__title">{{ post.title }}</p>
        <p v-if="post.description">{{ post.description }}</p>
      </div>
    </article>
  </div>
</template>
