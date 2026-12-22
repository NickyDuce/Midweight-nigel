<script setup lang="ts">
import {onBeforeUnmount, ref, watch} from 'vue'
import gsap from 'gsap'
import {SplitText} from 'gsap/SplitText'
import type {Project} from '../lib/content'
import {useNavPanel} from '../composables/useNavPanel'

// The About panel, bottom left of the desktop shell, on the home page only (SiteShell sets `open`). It opens with the
// navigation or a menu (open) and shows the About
// copy, or the Work list while Work is held. Opening wipes the box up from its bottom edge; then the text rises line by
// line behind its mask. Closing runs the same steps in reverse.
const props = defineProps<{open: boolean; intro: string; projects: Project[]}>()

gsap.registerPlugin(SplitText)

const {content} = useNavPanel()
const root = ref<HTMLElement | null>(null)

const CLOSED = 'inset(100% 0% 0% 0%)'
const OPEN = 'inset(0% 0% 0% 0%)'

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const time = (seconds: number) => (reduced() ? 0 : seconds)

let timeline: gsap.core.Timeline | null = null
let splits: SplitText[] = []
// Changes whenever the panel opens or closes, so a text reveal that has been overtaken does not run.
let token = 0

function revert() {
  splits.forEach((split) => {
    try {
      split.revert()
    } catch {
      // The line was removed with its content, which is already gone.
    }
  })
  splits = []
}

// The text comes in once the box is open. Each line rises from behind its own mask. Work rows and the pager buttons
// rise the same way, and their boxes mask them while they move.
async function reveal() {
  const el = root.value
  if (!el) return
  const run = token
  await document.fonts.ready
  if (run !== token || !root.value) return
  revert()

  const lines: Element[] = []
  el.querySelectorAll<HTMLElement>('[data-reveal]').forEach((node) => {
    const split = SplitText.create(node, {type: 'lines', mask: 'lines'})
    splits.push(split)
    lines.push(...split.lines)
  })
  if (lines.length) {
    gsap.from(lines, {yPercent: 110, duration: time(0.8), stagger: time(0.1), ease: 'expo.out'})
  }

  const items = [...el.querySelectorAll<HTMLElement>('.work-row, .work-pager button')]
  if (items.length) {
    const masks = [...el.querySelectorAll<HTMLElement>('.work-list li, .work-pager')]
    masks.forEach((mask) => {
      mask.style.overflow = 'hidden'
    })
    gsap.from(items, {
      yPercent: 110,
      duration: time(0.8),
      stagger: time(0.1),
      ease: 'expo.out',
      onComplete: () => {
        masks.forEach((mask) => {
          mask.style.overflow = ''
        })
      },
    })
  }
}

// Step 1: the box wipes open from its bottom edge. Step 2: the text.
function expand() {
  const el = root.value
  if (!el) return
  const run = ++token
  timeline?.kill()
  timeline = gsap
    .timeline()
    .set(el, {visibility: 'visible', clipPath: CLOSED})
    .to(el, {clipPath: OPEN, duration: time(0.8), ease: 'expo.inOut'})
    .add(() => {
      if (run === token) void reveal()
    })
}

// The steps in reverse: the text goes first, then the box wipes shut and hides.
function collapse() {
  const el = root.value
  if (!el) return
  token++
  revert()
  timeline?.kill()
  timeline = gsap
    .timeline({
      onComplete: () => {
        gsap.set(el, {visibility: 'hidden'})
      },
    })
    .to(el, {clipPath: CLOSED, duration: time(0.6), ease: 'expo.inOut'})
}

watch(
  () => props.open,
  (value) => (value ? expand() : collapse()),
)

// Switching between the About copy and the Work list while open plays the text reveal again for the new content.
watch(content, () => {
  if (props.open) void reveal()
})

onBeforeUnmount(() => {
  timeline?.kill()
  revert()
})
</script>

<template>
  <div ref="root" class="about-panel" :class="{'is-open': open}">
    <template v-if="content === 'about'">
      <p class="about-panel__label" data-reveal>About me</p>
      <p class="about-panel__copy" data-reveal>{{ intro }}</p>
    </template>
    <WorkPanel v-else id="work-panel" :projects="projects" />
  </div>
</template>
