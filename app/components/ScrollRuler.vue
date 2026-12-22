<script setup lang="ts">
import {onBeforeUnmount, onMounted, ref} from 'vue'
import gsap from 'gsap'

/*
 * The scroll ruler, from the Osmo Supply resource (Scroll Ruler), ported to this project. GSAP comes from npm rather than
 * a CDN global. The ruler reads its position from the progress prop instead of window.scrollY, so the work page drives it
 * from its own visuals. A press or a drag on the rail reports a position through seek, and the arrow keys report a step
 * through step. The tick count, wave, cursor and idle settings are the resource's. The ticks are hidden from screen
 * readers, and the rail is a slider for them.
 */

const props = withDefaults(defineProps<{progress: number; label?: string}>(), {label: 'Visual progress'})
const emit = defineEmits<{seek: [position: number, speed: number]; step: [direction: number]}>()

const tickCount = 65
const waveSize = 0.6 // extra length of the tick at your position, 0.6 is 60% longer
const waveWidth = 0.035 // share of the rail the wave spreads over
const speedBoost = 1 // how much fast movement grows the wave
const cursorSize = 1.2 // extra length under the cursor, 0 switches it off
const cursorWidth = 0.06 // share of the rail the cursor wave spreads over
const idleDelay = 1.2 // seconds without movement or hovering before the rail goes idle

const ticks = Array.from({length: tickCount}, (_, i) => i)
const root = ref<HTMLElement | null>(null)
const list = ref<HTMLElement | null>(null)

/** The size of each tick: major on every 10th, mid on every 5th and minor on the rest, as in the resource. */
function tickSize(i: number): string {
  if (i % 10 === 0) return 'major'
  return i % 5 === 0 ? 'mid' : 'minor'
}

function gaussian(distance: number, width: number): number {
  return Math.exp(-(distance * distance) / (2 * width * width))
}

let tickEls: HTMLElement[] = []
let tickSetters: Array<(value: number) => void> = []
let tickPositions: number[] = []
let tickStatus: string[] = []
let values: number[] = []
let reduceQuery: MediaQueryList | null = null
let lastMarker = 0
let speed = 0
let currentIndex = -1
let rootStatus = ''
let lastActive = 0
let cursorTarget = 0
let cursorStrength = 0
let pointerPosition = 0.5
let pressed = false
let lastPosition = 0
let lastTime = 0

/** Where the pointer is along the rail, 0 at the top and 1 at the bottom. */
function positionOf(event: PointerEvent): number {
  const rect = list.value?.getBoundingClientRect()
  if (!rect || rect.height === 0) return 0
  return gsap.utils.clamp(0, 1, (event.clientY - rect.top) / rect.height)
}

function onPointerDown(event: PointerEvent): void {
  pressed = true
  root.value?.setPointerCapture(event.pointerId)
  lastPosition = positionOf(event)
  lastTime = performance.now()
  emit('seek', lastPosition, 0.5)
}

/** A drag along the rail scrubs: the speed of the drag sets how fast the visual comes in. */
function onPointerMove(event: PointerEvent): void {
  if (!pressed) return
  const position = positionOf(event)
  const now = performance.now()
  const seconds = Math.max(now - lastTime, 8) / 1000
  const rate = Math.abs(position - lastPosition) / seconds // rail lengths a second
  lastPosition = position
  lastTime = now
  emit('seek', position, Math.min(rate / 2, 1))
}

function onPointerUp(): void {
  pressed = false
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'ArrowDown' || event.key === 'ArrowRight') {
    event.preventDefault()
    emit('step', 1)
  } else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') {
    event.preventDefault()
    emit('step', -1)
  }
}

function onWindowPointerMove(event: PointerEvent): void {
  if (event.pointerType !== 'mouse' || !list.value || !root.value) return
  const rect = list.value.getBoundingClientRect()
  const reach = rect.height * 0.25
  const distance = Math.max(event.clientX - rect.left - root.value.offsetWidth * 0.5, 0)
  cursorTarget = gsap.utils.clamp(0, 1, 1 - distance / reach)
  pointerPosition = (event.clientY - rect.top) / rect.height
}

function onLeave(): void {
  cursorTarget = 0
}

function update(time: number): void {
  const frame = Math.min(gsap.ticker.deltaRatio(60), 3)
  const reduceMotion = reduceQuery?.matches ?? false
  const marker = gsap.utils.clamp(0, 1, props.progress)
  const moved = Math.abs(marker - lastMarker)
  lastMarker = marker

  // Speed is how far the marker moved in a frame. A step to the next visual is a fast move, so the wave swells.
  const speedNow = reduceMotion ? 0 : Math.min(moved / frame / 0.015, 1)
  const speedEase = speedNow > speed ? 0.3 : 0.05
  speed += (speedNow - speed) * Math.min(speedEase * frame, 1)

  cursorStrength += (cursorTarget - cursorStrength) * Math.min(0.15 * frame, 1)

  const waveAmount = waveSize * (1 + speedBoost * speed)
  const waveSpread = waveWidth * (1 + speedBoost * 0.8 * speed)
  const follow = reduceMotion ? 1 : Math.min(0.2 * frame, 1)

  for (let i = 0; i < tickCount; i++) {
    const position = tickPositions[i] ?? 0
    let target = waveAmount * gaussian(position - marker, waveSpread)
    if (cursorSize > 0) target += cursorSize * cursorStrength * gaussian(position - pointerPosition, cursorWidth)
    const value = (values[i] ?? 0) + (target - (values[i] ?? 0)) * follow
    values[i] = value
    tickSetters[i]?.(1 + value)
  }

  const nextIndex = Math.round(marker * (tickCount - 1))
  if (nextIndex !== currentIndex) {
    currentIndex = nextIndex
    tickEls.forEach((tick, i) => {
      let status = 'upcoming'
      if (i === currentIndex) status = 'current'
      else if (marker > 0 && (tickPositions[i] ?? 0) <= marker) status = 'passed'
      if (tickStatus[i] === status) return
      tickStatus[i] = status
      tick.setAttribute('data-scroll-ruler-status', status)
    })
  }

  if (speed > 0.02 || cursorStrength > 0.1 || root.value?.matches(':focus-within')) lastActive = time
  const nextStatus = time - lastActive < idleDelay ? 'active' : 'idle'
  if (nextStatus !== rootStatus && root.value) {
    rootStatus = nextStatus
    root.value.setAttribute('data-scroll-ruler-status', nextStatus)
  }
}

onMounted(() => {
  if (!list.value || !root.value) return
  tickEls = Array.from(list.value.querySelectorAll<HTMLElement>('.scroll-ruler__tick'))
  tickSetters = tickEls.map((tick) => gsap.quickSetter(tick, 'scaleX') as (value: number) => void)
  tickPositions = tickEls.map((_, i) => i / (tickCount - 1))
  tickStatus = tickEls.map(() => '')
  values = tickEls.map(() => 0)
  reduceQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
  lastMarker = gsap.utils.clamp(0, 1, props.progress)
  window.addEventListener('pointermove', onWindowPointerMove)
  document.documentElement.addEventListener('pointerleave', onLeave)
  gsap.ticker.add(update)
})

onBeforeUnmount(() => {
  gsap.ticker.remove(update)
  window.removeEventListener('pointermove', onWindowPointerMove)
  document.documentElement.removeEventListener('pointerleave', onLeave)
})
</script>

<template>
  <nav
    ref="root"
    class="scroll-ruler"
    role="slider"
    tabindex="0"
    aria-orientation="vertical"
    aria-valuemin="0"
    aria-valuemax="100"
    :aria-valuenow="Math.round(progress * 100)"
    :aria-label="label"
    @pointerdown="onPointerDown"
    @pointermove="onPointerMove"
    @pointerup="onPointerUp"
    @pointercancel="onPointerUp"
    @keydown="onKeydown"
  >
    <div ref="list" class="scroll-ruler__list" aria-hidden="true">
      <div v-for="i in ticks" :key="i" class="scroll-ruler__tick" :data-scroll-ruler-size="tickSize(i)"></div>
    </div>
  </nav>
</template>
