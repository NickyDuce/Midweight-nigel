<script setup lang="ts">
import {nextTick, onBeforeUnmount, ref, watch} from 'vue'
import gsap from 'gsap'
import {SplitText} from 'gsap/SplitText'
import type {Project} from '../lib/content'
import {useNavPanel} from '../composables/useNavPanel'

// The About panel, bottom left of the desktop shell, on the home page only (SiteShell sets `open`). It opens with the
// navigation or a menu (open) and shows the About copy, or the Work list while Work is held. It opens in two stages:
// a blank, square-cornered box grows up from its bottom edge; then its corners round as the text rises line by line from
// behind its mask. Closing runs the same stages in reverse, and the frost behind lingers after it (dock.css).
const props = defineProps<{open: boolean; intro: string; projects: Project[]}>()

gsap.registerPlugin(SplitText)

const {content} = useNavPanel()
const root = ref<HTMLElement | null>(null)
// What the box holds. It follows the drop-down only while open, so the box closes with what it was showing.
const shown = ref(content.value)

const CLOSED = 'inset(100% 0% 0% 0%)'
const OPEN = 'inset(0% 0% 0% 0%)'
const RADIUS = 20

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const time = (seconds: number) => (reduced() ? 0 : seconds)

let timeline: gsap.core.Timeline | null = null
let splits: SplitText[] = []
// The text lines, work rows and pager buttons that rise and sink, and the boxes that mask the last two.
let movers: Element[] = []
let masks: HTMLElement[] = []
// The Work list's visual box. It has no mask of its own, so it wipes up and down with the text.
let visual: HTMLElement | null = null
// Changes whenever the panel opens, closes or changes content, so a step that has been overtaken does not run.
let token = 0

const clip = (on: boolean) => masks.forEach((mask) => (mask.style.overflow = on ? 'hidden' : ''))

function revert() {
  splits.forEach((split) => {
    try {
      split.revert()
    } catch {
      // The line was removed with its content, which is already gone.
    }
  })
  splits = []
  clip(false)
  if (movers.length) gsap.set(movers, {clearProps: 'transform'})
  if (visual) gsap.set(visual, {clearProps: 'clipPath'})
  movers = []
  masks = []
  visual = null
}

// Splits the content now in the box and tucks every piece below its mask, ready to rise.
function tuck(el: HTMLElement) {
  revert()
  el.querySelectorAll<HTMLElement>('[data-reveal]').forEach((node) => {
    const split = SplitText.create(node, {type: 'lines', mask: 'lines'})
    splits.push(split)
    movers.push(...split.lines)
  })
  movers.push(...el.querySelectorAll('.work-row, .work-pager button'))
  masks = [...el.querySelectorAll<HTMLElement>('.work-list li, .work-pager')]
  clip(true)
  if (movers.length) gsap.set(movers, {yPercent: 110})
  visual = el.querySelector<HTMLElement>('.work-visual')
  if (visual) gsap.set(visual, {clipPath: CLOSED})
}

// Waits for the content and the font, which the line breaks depend on.
async function settled(run: number) {
  await nextTick()
  await document.fonts.ready
  return run === token ? root.value : null
}

const rise = () => ({yPercent: 0, duration: time(0.8), stagger: time(0.08), ease: 'expo.out', onComplete: () => clip(false)})

async function expand() {
  if (!root.value) return
  const run = ++token
  timeline?.kill()
  root.value.setAttribute('data-blank', '')
  if (root.value.style.visibility !== 'visible') gsap.set(root.value, {visibility: 'visible', clipPath: CLOSED, borderRadius: 0})
  shown.value = content.value
  const el = await settled(run)
  if (!el) return
  tuck(el)

  // Stage 1: the blank box grows, flat-edged. Stage 2: the corners round while the text rises.
  timeline = gsap
    .timeline()
    .to(el, {clipPath: OPEN, borderRadius: 0, duration: time(0.7), ease: 'expo.inOut'})
    .add(() => el.removeAttribute('data-blank'))
    .addLabel('text')
    .to(el, {borderRadius: RADIUS, duration: time(0.6), ease: 'power2.inOut'}, 'text')
  if (movers.length) timeline.to(movers, rise(), 'text')
  if (visual) timeline.to(visual, {clipPath: OPEN, duration: time(0.6), ease: 'expo.out'}, 'text')
}

// The stages in reverse: the text sinks as the corners flatten, then the blank box shrinks away and hides.
function collapse() {
  const el = root.value
  if (!el) return
  token++
  timeline?.kill()
  clip(true)
  timeline = gsap.timeline({
    onComplete: () => {
      gsap.set(el, {visibility: 'hidden'})
      revert()
    },
  })
  if (movers.length) {
    timeline.to(movers, {yPercent: 110, duration: time(0.45), stagger: {each: time(0.035), from: 'end'}, ease: 'power3.in'}, 0)
  }
  if (visual) timeline.to(visual, {clipPath: CLOSED, duration: time(0.45), ease: 'power3.in'}, 0)
  timeline
    .to(el, {borderRadius: 0, duration: time(0.45), ease: 'power2.inOut'}, 0)
    .add(() => el.setAttribute('data-blank', ''))
    .to(el, {clipPath: CLOSED, duration: time(0.7), ease: 'expo.inOut'})
}

watch(
  () => props.open,
  (value) => (value ? void expand() : collapse()),
)

// Switching between the About copy and the Work list while open plays the text reveal again for the new content. If
// the box is still blank, it starts over with the new content.
watch(content, async () => {
  if (!props.open || shown.value === content.value) return
  // A click outside closes the Work list first and then, as focus leaves the navigation, the panel. Wait a frame, so
  // the box closes with the list still in it.
  await new Promise(requestAnimationFrame)
  if (!props.open || shown.value === content.value) return
  if (root.value?.hasAttribute('data-blank')) return void expand()
  const run = ++token
  timeline?.kill()
  revert()
  shown.value = content.value
  const el = await settled(run)
  if (!el) return
  el.removeAttribute('data-blank')
  tuck(el)
  timeline = gsap.timeline().to(el, {clipPath: OPEN, borderRadius: RADIUS, duration: time(0.4), ease: 'power2.out'}, 0)
  if (movers.length) timeline.to(movers, rise(), 0)
  if (visual) timeline.to(visual, {clipPath: OPEN, duration: time(0.6), ease: 'expo.out'}, 0)
})

onBeforeUnmount(() => {
  token++
  timeline?.kill()
  revert()
})
</script>

<template>
  <div ref="root" class="about-panel" :class="{'is-open': open}">
    <template v-if="shown === 'about'">
      <p class="about-panel__label" data-reveal>About me</p>
      <p class="about-panel__copy" data-reveal>{{ intro }}</p>
    </template>
    <WorkPanel v-else id="work-panel" :projects="projects" />
  </div>
</template>
