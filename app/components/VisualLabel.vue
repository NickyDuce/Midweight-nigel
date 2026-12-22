<script setup lang="ts">
/**
 * The cursor label on a visual. It follows the pointer over the visual (see tile-hover.ts), and
 * track.ts sets its text for the card's state: Open on a closed card, Expand on an open card, and
 * Close once the card is expanded. The label is a frost-glass pill.
 */
</script>

<template>
  <span class="open-plus" data-open-plus aria-hidden="true">
    <button
      type="button"
      class="open-plus-btn"
      data-action
      data-magnetic-strength="24"
      data-magnetic-strength-inner="12"
      tabindex="-1"
    >
      <span class="open-glyph" data-magnetic-inner-target>Open</span>
    </button>
  </span>
</template>
