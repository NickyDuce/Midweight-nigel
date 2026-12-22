<script setup lang="ts">
import {computed, onBeforeUnmount, onMounted, ref, watch} from 'vue'
import {useDock, type DockName} from '../composables/useDock'
import {DESKTOP_GEOMETRY, mountDockGoo, type DockGeometry, type DockGoo} from '../scripts/dock-goo'
import {mountGlassHover} from '../scripts/glass-hover'

// One vertical menu of the shell, with the core bar's gooey motion (scripts/dock-goo.ts). At rest it is its toggle: a
// circle with the plus, and the label. Open, its items step out from the toggle, down (direction "down") or up ("up").
// A mouse hover opens it; a click holds it open until the next click, a click outside it, or Escape. Keyboard focus
// opens it too.
//
// The desktop menus and the mobile menus use this one component. `geometry` sizes it (dock-goo.ts), `media` says where
// its motion runs (the menu is hidden elsewhere, so it is not measured there), `icon` is the plus, and `restRow` is the
// item the circle rests beside when the menu is open and nothing is hovered (the current page on mobile). With
// `follow`, the circle moves to the row of the item under the pointer, or the item with keyboard focus.
const props = withDefaults(
  defineProps<{
    name: DockName
    label: string
    direction: 'up' | 'down'
    items: Array<{width?: number}>
    follow?: boolean
    media: string
    geometry?: DockGeometry
    icon?: {src: string; width: number; height: number}
    restRow?: number | null
    bridge?: boolean
  }>(),
  {
    follow: false,
    geometry: () => DESKTOP_GEOMETRY,
    icon: () => ({src: '/graphics/+.svg', width: 12, height: 12}),
    restRow: null,
    bridge: true,
  },
)

const CLOSE_DELAY = 320 // ms the menu stays open after the pointer leaves

const root = ref<HTMLElement | null>(null)
const pointerOver = ref(false)
const focusWithin = ref(false)
const held = ref(false)
const hovered = ref<number | null>(null)
const open = computed(() => pointerOver.value || focusWithin.value || held.value)

const {setOpen} = useDock()
let motion: DockGoo | null = null
let closeTimer: ReturnType<typeof setTimeout> | undefined
let unmountGlass: (() => void) | null = null
// Where the motion runs: only where this menu shows. Below or above that width, it is hidden and not measured.
const shows = typeof window === 'undefined' ? null : window.matchMedia(props.media)

watch(open, (value) => {
  setOpen(props.name, value)
  motion?.setOpen(value)
  syncRow()
})

watch([hovered, () => props.restRow], syncRow)

// The circle's row: the hovered item when following, else the rest row while the menu is open, else the toggle's row.
function syncRow() {
  const row = props.follow && hovered.value !== null ? hovered.value : open.value ? props.restRow : null
  motion?.setRow(row)
}

function must<T extends Element>(selector: string): T {
  const el = root.value?.querySelector<T>(selector)
  if (!el) throw new Error(`dock: missing ${selector}`)
  return el
}

function mountMotion() {
  if (motion || !root.value) return
  const svgPaths = root.value.querySelectorAll<SVGPathElement>('.dock__path')
  motion = mountDockGoo({
    root: root.value,
    icon: must<HTMLElement>('.dock__pill--icon'),
    label: must<HTMLElement>('.dock__pill--label'),
    labelText: must<HTMLElement>('.dock__text'),
    items: Array.from(root.value.querySelectorAll<HTMLElement>('.dock__item')),
    widths: props.items.map((item) => item.width),
    direction: props.direction,
    labelPath: svgPaths[0] as SVGPathElement,
    itemsPath: svgPaths[1] as SVGPathElement,
    geometry: props.geometry,
    bridge: props.bridge,
  })
  if (open.value) motion.setOpen(true)
  syncRow()
}

function unmountMotion() {
  motion?.destroy()
  motion = null
}

function syncMotion() {
  if (shows?.matches) mountMotion()
  else unmountMotion()
}

onMounted(() => {
  syncMotion()
  shows?.addEventListener('change', syncMotion)
  document.addEventListener('pointerdown', onPointerdown)
  if (root.value) unmountGlass = mountGlassHover(root.value)
})

function enter(event: PointerEvent) {
  if (event.pointerType !== 'mouse') return
  clearTimeout(closeTimer)
  pointerOver.value = true
}

function leave(event: PointerEvent) {
  hovered.value = null
  if (event.pointerType !== 'mouse') return
  clearTimeout(closeTimer)
  closeTimer = setTimeout(() => (pointerOver.value = false), CLOSE_DELAY)
}

// The row under the pointer, worked out from where the pointer is, not from which item it touches. An item tucked
// under the toggle becomes clickable as the menu opens, so an item's own enter event would fire before the pointer
// has moved. Pointer moves only, so a still pointer keeps the circle where it is.
function onPointermove(event: PointerEvent) {
  if (!props.follow || !root.value) return
  const {h, first, step} = props.geometry
  const y = event.clientY - root.value.getBoundingClientRect().top
  const rel = props.direction === 'down' ? y - first : -y - (first - h)
  const index = Math.floor(rel / step)
  const inside = index >= 0 && index < props.items.length && rel - index * step < h
  hovered.value = inside ? index : null
}

// Focus opens the menu only from the keyboard. A mouse or touch press already toggles it through the click, and
// letting the focus open it too would stop a second tap from closing it.
function onFocusin(event: FocusEvent) {
  const target = event.target as HTMLElement | null
  if (target?.matches?.(':focus-visible')) focusWithin.value = true
}

function onFocusout(event: FocusEvent) {
  const next = event.relatedTarget
  if (!(next instanceof Node) || !root.value?.contains(next)) {
    focusWithin.value = false
    hovered.value = null
  }
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && held.value) held.value = false
}

// A press outside the menu lets go of a held menu.
function onPointerdown(event: PointerEvent) {
  if (held.value && !root.value?.contains(event.target as Node)) held.value = false
}

onBeforeUnmount(() => {
  shows?.removeEventListener('change', syncMotion)
  document.removeEventListener('pointerdown', onPointerdown)
  clearTimeout(closeTimer)
  unmountMotion()
  unmountGlass?.()
  unmountGlass = null
  setOpen(props.name, false)
})
</script>

<template>
  <div
    ref="root"
    class="dock"
    :class="[`dock--${name}`, `dock--${direction}`, {'is-open': open, 'is-held': held, 'has-row': restRow !== null}]"
    @pointerenter="enter"
    @pointerleave="leave"
    @pointermove="onPointermove"
    @focusin="onFocusin"
    @focusout="onFocusout"
    @keydown="onKeydown"
  >
    <svg class="dock__bridge" aria-hidden="true" focusable="false">
      <path class="dock__path dock__path--label"></path>
      <path class="dock__path dock__path--items"></path>
    </svg>

    <span class="dock__pill dock__pill--icon glass-button" aria-hidden="true">
      <img :src="icon.src" alt="" :width="icon.width" :height="icon.height" />
    </span>

    <button type="button" class="dock__toggle" :aria-expanded="open" @click="held = !held">
      <span class="dock__pill dock__pill--label glass-button"><span class="dock__text">{{ label }}</span></span>
    </button>

    <div v-for="(item, i) in items" :key="i" class="dock__pill dock__item glass-button">
      <slot name="item" :item="item" :index="i" />
    </div>

    <!-- Anything that sits beside the stack, in the circle's column (the mobile Playing cover). -->
    <slot />
  </div>
</template>
