<script setup lang="ts">
// The + and X of the glass buttons, drawn at 14 px in the text colour.
defineProps<{name: 'plus' | 'close'}>()
</script>

<template>
  <svg class="glyph-icon" width="14" height="14" viewBox="0 0 14 14" fill="currentColor" aria-hidden="true" focusable="false">
    <path v-if="name === 'plus'" d="M7.69 6.41H14v1.23H7.69V14H6.31V7.64H0V6.41h6.31V0h1.38z" />
    <path v-else d="M1.93 1.05 7 6.13l5.07-5.08.88.88L7.87 7l5.08 5.07-.88.88L7 7.87l-5.07 5.08-.88-.88L6.13 7 1.05 1.93z" />
  </svg>
</template>
