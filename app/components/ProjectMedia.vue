<script setup lang="ts">
import {computed} from 'vue'
import type {ImageMedia, Project, VideoMedia} from '../lib/content'
import LiveVideo from './LiveVideo.vue'
import VisualLabel from './VisualLabel.vue'

/**
 * The open-state media of a project tile: the project video, then its gallery (column or grid),
 * or its sections (sections layout), then the visit link. Every copy of a tile renders the same media,
 * because the copy in the centre column is the one the reader sees and opens. Copies are hidden from
 * screen readers, so their images have no alt text and their visit link takes no focus. Each video
 * plays only while it is on screen, so the copies that are off screen stream nothing.
 *
 * The phone home shows its projects in HomeCarousel.vue instead, so this media is desktop only.
 */
const props = defineProps<{
  project: Project
  copy?: boolean
}>()

const hasMedia = computed(
  () =>
    !!props.project.cover ||
    props.project.videos.length > 0 ||
    props.project.gallery.length > 0 ||
    props.project.sections.some((s) => s.image || s.video),
)

const isSections = computed(() => props.project.layout === 'sections')
const isGrid = computed(() => props.project.layout === 'grid')

function videoTitle(video: VideoMedia): string {
  return `${props.project.title} video ${video.playbackId.slice(0, 4)}`
}

function altOf(image: ImageMedia): string {
  return props.copy ? '' : image.alt || props.project.title
}
</script>

<template>
  <div class="shots" data-lenis-prevent-horizontal :class="{'shots--grid': isGrid && !isSections}">
    <template v-if="isSections">
      <section v-for="(section, i) in project.sections" :key="i" class="shot-section">
        <p v-if="section.heading" class="shot-heading">{{ section.heading }}</p>
        <p v-if="section.body" class="shot-body">{{ section.body }}</p>
        <figure v-if="section.image" class="shot shot--image" data-visual>
          <img
            :src="section.image.src"
            :srcset="section.image.srcset"
            sizes="(min-width: 900px) 480px, 78vw"
            :width="section.image.width"
            :height="section.image.height"
            :alt="altOf(section.image)"
            loading="lazy"
            decoding="async"
          />
          <figcaption v-if="section.image.caption" class="shot-caption">{{ section.image.caption }}</figcaption>
          <VisualLabel />
        </figure>
        <div v-if="section.video" class="shot shot--video" data-visual>
          <LiveVideo :playback-id="section.video.playbackId" :title="videoTitle(section.video)" />
          <VisualLabel />
        </div>
      </section>
    </template>

    <template v-else>
      <div v-for="(video, i) in project.videos" :key="i" class="shot shot--video" data-visual>
        <LiveVideo :playback-id="video.playbackId" :title="videoTitle(video)" />
        <VisualLabel />
      </div>
      <figure v-for="(image, i) in project.gallery" :key="i" class="shot shot--image" data-visual>
        <img
          :src="image.src"
          :srcset="image.srcset"
          :sizes="isGrid ? '(min-width: 900px) 230px, 78vw' : '(min-width: 900px) 480px, 78vw'"
          :width="image.width"
          :height="image.height"
          :alt="altOf(image)"
          loading="lazy"
          decoding="async"
        />
        <figcaption v-if="image.caption" class="shot-caption">{{ image.caption }}</figcaption>
        <VisualLabel />
      </figure>
    </template>

    <!-- Projects with no media keep the grey placeholders from the design. -->
    <template v-if="!hasMedia">
      <figure v-for="n in 2" :key="n" class="shot" data-visual>
        <VisualLabel />
      </figure>
    </template>

    <a
      v-if="project.visitUrl"
      class="visit"
      :href="project.visitUrl"
      target="_blank"
      rel="noopener"
      :tabindex="copy ? -1 : undefined"
    >Visit project</a>
  </div>
</template>
