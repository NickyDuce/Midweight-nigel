<script setup lang="ts">
// The project list in the Work drop-down, shown while the drop-down is held open. Five projects per page.
// Hovering a row slides that project's visual into the box on the right (useSlidingVisual). Positions come
// from the Figma nav variation (node 128:2264).
import {computed, ref, watch} from 'vue'
import type {Project} from '../lib/content'
import {useSlidingVisual} from '../composables/useSlidingVisual'

const props = defineProps<{projects: Project[]}>()

const PER_PAGE = 5
const page = ref(0)
const pageCount = computed(() => Math.max(1, Math.ceil(props.projects.length / PER_PAGE)))
const rows = computed(() => props.projects.slice(page.value * PER_PAGE, (page.value + 1) * PER_PAGE))
const hasPrevious = computed(() => page.value > 0)
const hasNext = computed(() => page.value < pageCount.value - 1)

const turn = (step: number) => {
  page.value = Math.min(Math.max(page.value + step, 0), pageCount.value - 1)
}

// The number follows the project's place in the whole list, so page two starts at 06.
const numberOf = (index: number) => String(page.value * PER_PAGE + index + 1).padStart(2, '0')

const visual = ref<HTMLElement | null>(null)
const list = ref<HTMLElement | null>(null)
const {show, hide} = useSlidingVisual(visual)

// Moving between rows keeps the visual; leaving the list, or focus leaving it, slides the visual out.
function onFocusout(event: FocusEvent) {
  const next = event.relatedTarget
  if (!(next instanceof Node) || !list.value?.contains(next)) hide()
}

// Another page of projects starts with nothing showing in the box.
watch(page, hide)
</script>

<template>
  <div class="work-panel">
    <div class="work-pager">
      <button type="button" :disabled="!hasPrevious" @click="turn(-1)">Previous</button>
      <button type="button" :disabled="!hasNext" @click="turn(1)">Next →</button>
    </div>

    <ol ref="list" class="work-list" @mouseleave="hide" @focusout="onFocusout">
      <li v-for="(project, index) in rows" :key="project.id" @mouseenter="show(project)" @focusin="show(project)">
        <NuxtLink class="work-row" :to="`/work/${project.slug}`">
          <span class="work-number">{{ numberOf(index) }}.</span>
          <span class="work-title">{{ project.title }},</span>
          <span class="work-service">{{ project.categories.join(', ') }}</span>
        </NuxtLink>
      </li>
    </ol>

    <div ref="visual" class="work-visual" aria-hidden="true"></div>
  </div>
</template>
