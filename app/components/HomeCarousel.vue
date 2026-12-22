<script setup lang="ts">
import {computed, ref} from 'vue'
import type {ImageMedia, Project, VideoMedia} from '../lib/content'
import LiveVideo from './LiveVideo.vue'

/**
 * The phone home: the owner's name and availability, then the projects in one horizontal row that snaps, so the
 * project in the middle of the screen is the one showing. Each project's visuals share one square frame. A tap on the
 * frame shows its next visual, a glass pill of dots shows which one is showing and can be tapped to jump, and the plus
 * opens the project's page. The visuals run in order: the cover, the videos, the gallery and then the sections. A
 * project with no media shows one grey frame. The desktop track (scripts/track.ts) is not used here.
 */
const props = defineProps<{projects: Project[]; name: string; availability: string}>()

const plusIcon = '/graphics/plus-rest.svg'
const availabilityDot = '/graphics/Availability Status _ available.svg'

type Visual =
  | {kind: 'image'; image: ImageMedia}
  | {kind: 'video'; playbackId: string; title: string}
  | {kind: 'empty'}

function videoVisual(project: Project, video: VideoMedia): Visual {
  return {kind: 'video', playbackId: video.playbackId, title: `${project.title} video ${video.playbackId.slice(0, 4)}`}
}

function visualsOf(project: Project): Visual[] {
  const visuals: Visual[] = []
  if (project.cover) visuals.push({kind: 'image', image: project.cover})
  for (const video of project.videos) visuals.push(videoVisual(project, video))
  for (const image of project.gallery) visuals.push({kind: 'image', image})
  for (const section of project.sections) {
    if (section.image) visuals.push({kind: 'image', image: section.image})
    if (section.video) visuals.push(videoVisual(project, section.video))
  }
  return visuals.length ? visuals : [{kind: 'empty'}]
}

/** The visual each project is showing, by project id. A project not in the map shows its first visual. */
const shown = ref<Record<string, number>>({})

function show(id: string, index: number): void {
  shown.value = {...shown.value, [id]: index}
}

const cards = computed(() =>
  props.projects.map((project) => {
    const visuals = visualsOf(project)
    const index = Math.min(shown.value[project.id] ?? 0, visuals.length - 1)
    const visual: Visual = visuals[index] ?? {kind: 'empty'}
    return {project, visuals, index, visual}
  }),
)

function next(card: {project: Project; visuals: Visual[]; index: number}): void {
  show(card.project.id, (card.index + 1) % card.visuals.length)
}
</script>

<template>
  <section class="home-carousel" aria-label="Projects" data-animate>
    <div class="home-carousel-intro">
      <p class="home-carousel-name">{{ name }}</p>
      <p v-if="availability" class="home-carousel-status">
        <img :src="availabilityDot" alt="" width="6" height="6" />
        <span>{{ availability }}</span>
      </p>
    </div>

    <ul class="home-carousel-track" data-lenis-prevent-horizontal>
      <li v-for="card in cards" :key="card.project.id" class="home-carousel-card">
        <div class="home-carousel-frame">
          <div :key="`${card.project.id}-${card.index}`" class="home-carousel-media">
            <img
              v-if="card.visual.kind === 'image'"
              :src="card.visual.image.src"
              :srcset="card.visual.image.srcset"
              sizes="calc(100vw - 24px)"
              :width="card.visual.image.width"
              :height="card.visual.image.height"
              :alt="card.visual.image.alt || card.project.title"
              loading="lazy"
              decoding="async"
            />
            <LiveVideo
              v-else-if="card.visual.kind === 'video'"
              :playback-id="card.visual.playbackId"
              :title="card.visual.title"
            />
          </div>
          <button
            type="button"
            class="home-carousel-tap"
            :disabled="card.visuals.length < 2"
            :aria-label="`Next visual of ${card.project.title}`"
            @click="next(card)"
          ></button>

          <div class="home-carousel-controls">
            <ul class="slider-project-dots">
              <li v-for="(_, i) in card.visuals" :key="i" class="slider-project-dot">
                <button
                  type="button"
                  class="slider-project-dot-button"
                  :class="{'is-active': i === card.index}"
                  :aria-label="`Show visual ${i + 1} of ${card.visuals.length}`"
                  :aria-current="i === card.index ? 'true' : undefined"
                  @click="show(card.project.id, i)"
                >
                  <span class="slider-project-dot-button-icon" aria-hidden="true">
                    <svg viewBox="0 0 20 20"><circle r="10" cx="10" cy="10" fill="currentColor" /></svg>
                  </span>
                </button>
              </li>
            </ul>
            <NuxtLink class="home-carousel-plus" :to="`/work/${card.project.slug}`" :aria-label="`Open ${card.project.title}`">
              <img :src="plusIcon" alt="" width="14" height="14" />
            </NuxtLink>
          </div>
        </div>
      </li>
    </ul>
  </section>
</template>
