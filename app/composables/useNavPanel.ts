import {computed, type Ref} from 'vue'

/**
 * The navigation's drop-down. It opens in the About panel at the bottom right of the desktop shell (AboutPanel.vue), and
 * shows the About copy, or the Work list while Work is held. The bar and the shell read this state, so it lives in Nuxt
 * state.
 *
 * The panel is open when the pointer is over the bar, when keyboard focus is on the bar, when Work is held, and when the
 * intro is held on a narrow screen. Once the pointer leaves the bar, the panel stays open for a moment.
 */
export interface NavPanelState {
  /** Work is held open: the panel shows the project list. */
  work: boolean
  /** The intro is held open on a narrow screen, after a tap on the bar. */
  intro: boolean
  /** The pointer is over the bar, after the close delay. */
  hovering: boolean
  /** Keyboard focus is on the bar. */
  focusNav: boolean
  /** Below 900 px there is no hover, so only a held state and a tap open the panel. */
  narrow: boolean
}

// How long the panel stays open after the pointer leaves the bar.
const CLOSE_DELAY = 320
let closeTimer: ReturnType<typeof setTimeout> | undefined

export function useNavPanel() {
  const panel = useState<NavPanelState>('nav-panel', () => ({
    work: false,
    intro: false,
    hovering: false,
    focusNav: false,
    narrow: false,
  }))

  const open = computed(() => {
    const state = panel.value
    return state.hovering || (!state.narrow && state.focusNav) || state.work || state.intro
  })

  // The project list while Work is held, otherwise the About copy.
  const content = computed<'about' | 'work'>(() => (panel.value.work ? 'work' : 'about'))

  function setHover(on: boolean) {
    clearTimeout(closeTimer)
    if (on) {
      panel.value.hovering = true
    } else {
      closeTimer = setTimeout(() => {
        panel.value.hovering = false
      }, CLOSE_DELAY)
    }
  }

  // Mouse only: a touch does not hover. Focus leaving the bar closes it, unless focus moved within the bar.
  function handlers(element: Ref<HTMLElement | null>) {
    return {
      onPointerenter: (event: PointerEvent) => {
        if (event.pointerType === 'mouse') setHover(true)
      },
      onPointerleave: (event: PointerEvent) => {
        if (event.pointerType === 'mouse') setHover(false)
      },
      onFocusin: () => {
        panel.value.focusNav = true
      },
      onFocusout: (event: FocusEvent) => {
        const next = event.relatedTarget
        if (!(next instanceof Node) || !element.value?.contains(next)) panel.value.focusNav = false
      },
    }
  }

  return {panel, open, content, handlers}
}
