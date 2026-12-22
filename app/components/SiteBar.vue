<script setup lang="ts">
import {onBeforeUnmount, onMounted, ref} from 'vue'
import {mountGooeyNav} from '../scripts/gooey-nav'

// The site bar: the owner's name in a pill, a circle that splits off it, and a links pill that opens from the
// circle. The links go in the default slot. Markup and motion: this file and scripts/gooey-nav.ts. Styles:
// assets/css/gooey.css. The bar keeps the .bar class, so home.css still places it on narrow screens.
defineProps<{
  ownerName: string
}>()

const root = ref<HTMLElement | null>(null)
let unmount: (() => void) | null = null

onMounted(() => {
  if (!root.value) return
  // The hover area is the whole navigation, so the circle stays while the pointer is on the Work drop-down.
  const hoverArea = root.value.closest<HTMLElement>('.site-nav') ?? root.value
  unmount = mountGooeyNav(root.value, hoverArea)
})

onBeforeUnmount(() => {
  unmount?.()
  unmount = null
})
</script>

<template>
  <div ref="root" class="bar gn" data-state="rest">
    <div class="gn__shapes" aria-hidden="true">
      <svg class="gn__bridge"><path class="gn__path"></path></svg>
      <span class="gn__slot gn__slot--name"></span>
      <span class="gn__slot gn__slot--links"></span>
      <span class="gn__slot gn__slot--toggle"></span>
    </div>
    <div class="gn__items">
      <NuxtLink class="home-name gn__item gn__item--name" to="/">{{ ownerName }}</NuxtLink>
      <div id="gn-links" class="gn__item gn__item--links">
        <div class="gn__links home-nav">
          <slot />
        </div>
      </div>
      <button
        type="button"
        class="gn__item gn__item--toggle"
        aria-expanded="false"
        aria-controls="gn-links"
        aria-label="Open menu"
      >
        <span class="gn__plus" aria-hidden="true"></span>
      </button>
    </div>
  </div>
</template>
