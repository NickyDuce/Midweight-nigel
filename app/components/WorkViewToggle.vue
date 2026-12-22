<script setup lang="ts">
import type {WorkView} from '../scripts/work-view'

// The Grid and List toggle on the work page. The white pill slides behind the buttons (work.css), and the active
// button is the one the page shows.
defineProps<{view: WorkView}>()
const emit = defineEmits<{select: [view: WorkView]}>()

const options: {view: WorkView; label: string}[] = [
  {view: 'grid', label: 'Grid'},
  {view: 'list', label: 'List'},
]
</script>

<template>
  <nav class="work-view-switch" :class="`is-${view}`" aria-label="View">
    <button
      v-for="option in options"
      :key="option.view"
      type="button"
      class="work-view-switch-button"
      :class="{'is-active': view === option.view}"
      :aria-pressed="view === option.view"
      @click="emit('select', option.view)"
    >
      {{ option.label }}
    </button>
    <span class="work-view-switch-indicator" aria-hidden="true"></span>
  </nav>
</template>
