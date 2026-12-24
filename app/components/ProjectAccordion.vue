<script setup lang="ts">
import {nextTick, onBeforeUnmount, ref} from 'vue'
import gsap from 'gsap'
import {CustomEase} from 'gsap/CustomEase'

/*
 * A card of the project page, as in the Figma frames: a title row with an icon on a circle, which opens the card. At rest
 * the card is its title row; open, it is at least --open tall and shows its content. The height is driven by GSAP and then
 * handed back to the CSS, so a resize never leaves a stale height behind. The sizes come from --rest and --open
 * (project-page.css).
 */
const props = defineProps<{id: string; title: string; icon: 'plus' | 'layers'; tone: 'light' | 'dark'}>()
const emit = defineEmits<{toggle: [open: boolean]}>()

if (import.meta.client) {
  gsap.registerPlugin(CustomEase)
  CustomEase.create('slideshow-wipe', '0.625, 0.05, 0, 1')
}

const ICONS = {plus: '/graphics/plus-rest.svg', layers: '/graphics/Icons/Edit/Layer.svg'}

const card = ref<HTMLElement | null>(null)
const open = ref(false)
let tween: gsap.core.Tween | null = null

async function toggle(): Promise<void> {
  const el = card.value
  if (!el) return
  const from = el.offsetHeight
  tween?.kill()
  gsap.set(el, {clearProps: 'height,minHeight'})
  open.value = !open.value
  emit('toggle', open.value)
  await nextTick()
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const to = el.offsetHeight
  tween = gsap.fromTo(
    el,
    {height: from, minHeight: 0},
    {height: to, minHeight: 0, duration: 0.6, ease: 'slideshow-wipe', clearProps: 'height,minHeight'},
  )
}

onBeforeUnmount(() => tween?.kill())
</script>

<template>
  <div ref="card" class="pp-card" :class="[`pp-card--${props.tone}`, {'is-open': open}]">
    <h3 class="pp-card-heading">
      <button type="button" class="pp-card-head" :aria-expanded="open" :aria-controls="id" @click="toggle">
        <span class="pp-card-icon" :class="`pp-card-icon--${icon}`" aria-hidden="true"><img :src="ICONS[icon]" alt="" width="14" height="14" /></span>
        <span>{{ title }}</span>
      </button>
    </h3>
    <div :id="id" class="pp-card-body">
      <slot />
    </div>
  </div>
</template>
