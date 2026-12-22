<script setup lang="ts">
/**
 * Splits a line of text into characters for the staggering link effect. Each character rises when the link
 * that holds it is hovered or focused (see .stagger-link in home.css), a little after the one before it.
 * Vue renders the characters, so the text is in the page from the server and nothing is split after mount.
 */
defineProps<{text: string}>()

// Seconds between one character and the next.
const STEP = 0.01
</script>

<template>
  <span class="stagger-text">
    <span
      v-for="(char, i) in [...text]"
      :key="i"
      class="stagger-char"
      :class="{'is-space': char === ' '}"
      :style="{transitionDelay: `${i * STEP}s`}"
    >{{ char }}</span>
  </span>
</template>
