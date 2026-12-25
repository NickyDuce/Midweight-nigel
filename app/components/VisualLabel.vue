<script setup lang="ts">
/**
 * The cursor button on a visual. It follows the pointer over the visual (see tile-hover.ts), and track.ts sets
 * data-label for the card's state: open (a + on white glass) on a closed card, expand (a + on blue glass) on an open
 * card, and close (an X on white glass) once the card is expanded.
 */
</script>

<template>
  <span class="open-plus" data-open-plus aria-hidden="true">
    <button
      type="button"
      class="open-plus-btn"
      data-action
      data-label="open"
      data-magnetic-strength="24"
      data-magnetic-strength-inner="12"
      tabindex="-1"
    >
      <span class="open-glyph" data-magnetic-inner-target>
        <GlyphIcon class="open-glyph__plus" name="plus" />
        <GlyphIcon class="open-glyph__close" name="close" />
      </span>
    </button>
  </span>
</template>
