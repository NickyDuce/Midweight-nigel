<script setup lang="ts">
import {computed, nextTick, onBeforeUnmount, onMounted, ref, watch} from 'vue'
import gsap from 'gsap'
import {Observer} from 'gsap/Observer'
import type {JournalPost} from '../lib/content'

/*
 * The Journal's infinite grid (Figma frames 15:1128 and 15:1275), after the "infinite draggable grid" effect: one block
 * of pictures, five across, laid out four times over (two by two). Dragging, swiping or the wheel move the whole sheet,
 * which eases after the pointer and wraps round by one block, so it never ends. The four copies are identical, so the
 * wrap cannot be seen. A tap or click on a picture, not a drag, opens its post under the frosted arc of the page
 * transition. With no posts yet, the frame's grey blocks stand in and open nothing.
 */
const props = defineProps<{posts: JournalPost[]}>()

const COLUMNS = 5
/** The shapes of the frame's fifteen grey blocks, width over height, for posts with no picture yet. */
const SHAPES = [650 / 800, 800 / 500, 800 / 450, 600 / 800, 800 / 650, 800 / 600, 800 / 600, 600 / 800, 800 / 550, 600 / 800, 650 / 800, 600 / 800, 450 / 800, 750 / 800, 800 / 500]
/** A pointer that moves further than this, in px, is dragging and opens nothing. */
const DRAG_SLOP = 6

// Three rows at least, more when there are more posts than the fifteen places; fewer posts go round again.
const slots = computed(() => {
  const n = props.posts.length
  const count = Math.max(3, Math.ceil(n / COLUMNS)) * COLUMNS
  return Array.from({length: count}, (_, i) => {
    const post = n ? (props.posts[i % n] as JournalPost) : null
    const image = post?.hero ?? null
    return {key: `${i}-${post?.id ?? 'empty'}`, post: n ? i % n : -1, image, shape: image ? image.width / image.height : (SHAPES[i % SHAPES.length] as number), first: i < n}
  })
})

const viewport = ref<HTMLElement | null>(null)
const sheet = ref<HTMLElement | null>(null)
const openAt = ref<number | null>(null)

const {$frostArc} = useNuxtApp()
let opening = false
let unmounted = false

let observer: Observer | null = null
let resizer: ResizeObserver | null = null
let toX: ((value: number) => void) | null = null
let toY: ((value: number) => void) | null = null
const at = {x: 0, y: 0}
let pressed: {x: number; y: number} | null = null
let dragged = false
let opener: HTMLElement | null = null

/** Sets up the eased movement for the block's present size. */
function build(): void {
  const el = sheet.value
  if (!el || !el.offsetWidth) return
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  gsap.killTweensOf(el)
  const move = (axis: 'x' | 'y', size: number) => {
    const wrap = gsap.utils.wrap(-size, 0)
    const set = gsap.quickTo(el, axis, {
      duration: still ? 0.01 : 1.5,
      ease: 'power4',
      modifiers: {[axis]: gsap.utils.unitize((value: number) => wrap(value))},
    })
    gsap.set(el, {[axis]: wrap(at[axis])})
    set(at[axis], at[axis])
    return set
  }
  toX = move('x', el.offsetWidth / 2)
  toY = move('y', el.offsetHeight / 2)
}

function pan(dx: number, dy: number): void {
  at.x += dx
  at.y += dy
  toX?.(at.x)
  toY?.(at.y)
}

function onPointerdown(event: PointerEvent): void {
  pressed = {x: event.clientX, y: event.clientY}
  dragged = false
}

function onPointermove(event: PointerEvent): void {
  if (pressed && Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y) > DRAG_SLOP) dragged = true
}

const frames = () => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())))

// The arc rises over the grid, the post is put in place behind it, and the arc lifts away.
async function open(event: MouseEvent, post: number): Promise<void> {
  // A keyboard press has no detail; a drag that ends on a picture is not a tap.
  if (opening || post < 0 || (event.detail !== 0 && dragged)) return
  opener = event.currentTarget as HTMLElement
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    openAt.value = post
    return
  }
  opening = true
  const html = document.documentElement
  html.classList.add('is-arcing')
  await $frostArc.cover()
  if (!unmounted) {
    openAt.value = post
    await nextTick()
    await frames()
    await new Promise((done) => setTimeout(done, 150))
  }
  $frostArc.uncover({done: () => html.classList.remove('is-arcing')})
  opening = false
}

async function close(): Promise<void> {
  openAt.value = null
  await nextTick()
  opener?.focus({preventScroll: true})
}

// The keyboard reaches the first copy of each post; bring it to the middle of the screen.
function centre(event: FocusEvent): void {
  const target = event.currentTarget as HTMLElement
  if (!target.matches(':focus-visible')) return
  const box = target.getBoundingClientRect()
  pan(window.innerWidth / 2 - (box.left + box.width / 2), window.innerHeight / 2 - (box.top + box.height / 2))
}

function onKeydown(event: KeyboardEvent): void {
  if (openAt.value !== null) return
  const step = 160
  const by: Record<string, [number, number]> = {ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step]}
  const move = by[event.key]
  if (!move) return
  event.preventDefault()
  pan(...move)
}

onMounted(() => {
  gsap.registerPlugin(Observer)
  // The frame starts the sheet a little up and to the left.
  at.x = -37
  at.y = -5
  build()
  observer = Observer.create({
    target: viewport.value!,
    type: 'wheel,touch,pointer',
    preventDefault: true,
    dragMinimum: 3,
    onChange: (self) => {
      // The wheel moves the sheet against its direction, as scrolling does; a drag carries it along.
      if (self.event.type === 'wheel') pan(-self.deltaX, -self.deltaY)
      else pan(self.deltaX * 1.6, self.deltaY * 1.6)
    },
  })
  resizer = new ResizeObserver(() => build())
  resizer.observe(sheet.value!)
  window.addEventListener('keydown', onKeydown)
  // Have the carousel's libraries ready before the first post is opened.
  if (props.posts.length) void Promise.all([import('three'), import('hls.js')])
})

watch(slots, () => void nextTick(build))

onBeforeUnmount(() => {
  unmounted = true
  observer?.kill()
  resizer?.disconnect()
  window.removeEventListener('keydown', onKeydown)
  if (sheet.value) gsap.killTweensOf(sheet.value)
})
</script>

<template>
  <div ref="viewport" class="journal-view" :inert="openAt !== null" @pointerdown="onPointerdown" @pointermove="onPointermove">
    <div ref="sheet" class="journal-sheet">
      <ul v-for="copy in 4" :key="copy" class="journal-block" :aria-hidden="copy > 1 ? 'true' : undefined">
        <li v-for="slot in slots" :key="slot.key" class="journal-cell">
          <button
            type="button"
            class="journal-item"
            :class="{'is-tall': slot.shape < 1}"
            :style="{aspectRatio: String(slot.shape)}"
            :tabindex="copy === 1 && slot.first ? 0 : -1"
            :aria-label="slot.post < 0 ? undefined : `Open ${posts[slot.post]?.title}`"
            :aria-hidden="slot.post < 0 ? 'true' : undefined"
            :disabled="slot.post < 0"
            @click="open($event, slot.post)"
            @focus="centre"
          >
            <img
              v-if="slot.image"
              :src="slot.image.src"
              :srcset="slot.image.srcset"
              sizes="(min-width: 900px) 375px, 50vw"
              alt=""
              draggable="false"
              loading="lazy"
              decoding="async"
            />
            <span v-if="slot.post >= 0" class="journal-plus" aria-hidden="true"><GlyphIcon name="plus" /></span>
          </button>
        </li>
      </ul>
    </div>
  </div>

  <Transition name="journal-fade">
    <JournalPostView v-if="openAt !== null && posts[openAt]" :post="posts[openAt]!" @close="close" />
  </Transition>
</template>
