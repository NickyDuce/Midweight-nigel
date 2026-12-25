<script setup lang="ts">
import {computed, nextTick, onBeforeUnmount, onMounted, ref, watch} from 'vue'
import gsap from 'gsap'
import {SplitText} from 'gsap/SplitText'
import {monthYear, type Testimonial} from '../lib/content'

/*
 * Client quotes, one at a time, on a loop. Each line rises out from under a mask, holds, and leaves upward as the next
 * comes in. Every quote sits in the same grid cell, so the box keeps the height of the tallest and nothing below it
 * moves. It holds while the pointer or the keyboard is on it, and reduced motion shows the first quote only.
 */
const props = defineProps<{quotes: Testimonial[]}>()

/** Seconds a quote holds before the next one. */
const HOLD = 4.5

const root = ref<HTMLElement | null>(null)
const index = ref(0)
let splits: SplitText[] = []
let lines: Element[][] = []
let timer: gsap.core.Tween | null = null
let observer: ResizeObserver | null = null
let width = 0
let still = false

const by = (quote: Testimonial): string => ['— ' + (quote.name || 'Client'), monthYear(quote.date)].filter(Boolean).join(', ')
const many = computed(() => props.quotes.length > 1)

function clear(): void {
  timer?.kill()
  timer = null
  gsap.killTweensOf(lines.flat())
  splits.forEach((split) => split.revert())
  splits = []
  lines = []
}

function restart(): void {
  timer?.kill()
  timer = many.value ? gsap.delayedCall(HOLD, next) : null
}

function next(): void {
  const from = lines[index.value]
  index.value = (index.value + 1) % lines.length
  const to = lines[index.value]
  if (from) gsap.to(from, {yPercent: -110, duration: 0.6, ease: 'power3.in', stagger: 0.06, overwrite: true})
  if (to) gsap.fromTo(to, {yPercent: 110}, {yPercent: 0, duration: 0.9, ease: 'expo.out', stagger: 0.08, delay: 0.55, overwrite: true})
  restart()
}

/** Splits every quote into masked lines, leaving only the current one in view. */
function build(): void {
  const el = root.value
  if (!el || still) return
  clear()
  const items = Array.from(el.querySelectorAll<HTMLElement>('.quote-loop__item'))
  index.value = Math.min(index.value, Math.max(items.length - 1, 0))
  items.forEach((item, i) => {
    const split = new SplitText(item.querySelectorAll('.quote-loop__text, .quote-loop__by'), {type: 'lines', mask: 'lines'})
    splits.push(split)
    lines.push(split.lines)
    gsap.set(split.lines, {yPercent: i === index.value ? 0 : 110})
  })
  el.classList.add('is-ready')
  const current = lines[index.value]
  if (current) gsap.fromTo(current, {yPercent: 110}, {yPercent: 0, duration: 0.9, ease: 'expo.out', stagger: 0.08, delay: 0.3})
  restart()
}

const pause = (on: boolean): void => void timer?.paused(on)

watch(
  () => props.quotes,
  () => void nextTick(build),
)

onMounted(async () => {
  still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (still) return
  gsap.registerPlugin(SplitText)
  // Lines break where the loaded face breaks them.
  await document.fonts.ready
  if (!root.value) return
  width = root.value.offsetWidth
  build()
  observer = new ResizeObserver(() => {
    const now = root.value?.offsetWidth ?? 0
    if (now === width) return
    width = now
    build()
  })
  observer.observe(root.value)
})

onBeforeUnmount(() => {
  observer?.disconnect()
  clear()
})
</script>

<template>
  <div
    ref="root"
    class="quote-loop"
    :class="{'is-still': quotes.length < 1}"
    @pointerenter="pause(true)"
    @pointerleave="pause(false)"
    @focusin="pause(true)"
    @focusout="pause(false)"
  >
    <figure v-for="(quote, i) in quotes" :key="quote.id" class="quote-loop__item" :class="{'is-first': i === 0}">
      <blockquote class="quote-loop__text">“{{ quote.quote }}”</blockquote>
      <figcaption class="quote-loop__by">{{ by(quote) }}</figcaption>
    </figure>
  </div>
</template>

<style scoped>
.quote-loop {
  display: grid;
  justify-items: center;
  align-items: center;
  text-align: center;
}

.quote-loop__item {
  grid-area: 1 / 1;
  width: 100%;
  margin: 0;
}

/* Until the lines are split (and with reduced motion) only the first quote shows. */
.quote-loop:not(.is-ready) .quote-loop__item:not(.is-first) {
  visibility: hidden;
}

.quote-loop__text {
  margin: 0;
  font-size: 15px;
  line-height: 1.2;
  text-wrap: balance;
}

.quote-loop__by {
  margin-top: 4px;
  font-size: 12px;
  line-height: 1.2;
}
</style>
