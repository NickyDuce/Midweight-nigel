<script setup lang="ts">
import {computed} from 'vue'
import type {Project} from '../lib/content'
import ProjectMedia from './ProjectMedia.vue'
import StaggerText from './StaggerText.vue'
import VisualLabel from './VisualLabel.vue'

/**
 * One slide of the home track. Copies make the track loop: they carry no ids, no WebGL
 * and no tab stops. Pass project for a project tile, or kicker and heading for a text card.
 * scene marks the one card that holds the WebGL canvas, and anchor gives it the #about id.
 */
const props = defineProps<{
  index: number
  copy: boolean
  project?: Project
  kicker?: string
  heading?: string
  scene?: boolean
  anchor?: boolean
}>()

const tag = computed(() => props.project?.categories.join(' / ') ?? '')
</script>

<template>
  <article v-if="project" class="slide" data-slide :data-index="index" :aria-hidden="copy ? 'true' : undefined">
    <div class="zoom">
      <div class="media" data-visual data-open-plus-status="not-active">
        <img
          v-if="project.cover"
          class="cover"
          :src="project.cover.src"
          :srcset="project.cover.srcset"
          sizes="(min-width: 900px) 600px, calc(100vw - 40px)"
          :width="project.cover.width"
          :height="project.cover.height"
          :alt="copy ? '' : project.cover.alt"
          loading="lazy"
          decoding="async"
        />
        <button
          type="button"
          class="tile-hit"
          data-open
          :tabindex="copy ? -1 : undefined"
          :aria-label="`Open ${project.title}`"
        ></button>
        <VisualLabel />
      </div>
      <div class="caption">
        <NuxtLink class="caption-title stagger-link" :to="`/work/${project.slug}`" :tabindex="copy ? -1 : undefined"><StaggerText :text="project.title" /></NuxtLink>
        <span class="tag">{{ tag }}</span>
        <button
          type="button"
          class="close-btn"
          aria-label="Close"
          data-close
          data-magnetic-strength="24"
          data-magnetic-strength-inner="12"
          :tabindex="copy ? -1 : undefined"
        >
          <span data-magnetic-inner-target><GlyphIcon name="close" /></span>
        </button>
      </div>
      <p class="synopsis">{{ project.synopsis }}</p>
      <ProjectMedia :project="project" :copy="copy" />
    </div>
  </article>

  <article
    v-else
    class="slide"
    data-slide
    :data-index="index"
    :id="anchor && !copy ? 'about' : undefined"
    :aria-hidden="copy ? 'true' : undefined"
  >
    <div class="zoom">
      <div class="media media--intro" :data-webgl-media="scene && !copy ? 'true' : undefined" data-webgl-fill="#362217">
        <canvas v-if="scene && !copy" data-scene class="absolute inset-0 size-full" aria-hidden="true"></canvas>
        <p class="font-normal">{{ kicker }}</p>
        <p>{{ heading }}</p>
      </div>
    </div>
  </article>
</template>
