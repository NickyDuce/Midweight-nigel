import {watch} from 'vue'
import {NavigationFailureType, isNavigationFailure} from 'vue-router'
import {useDock} from '../composables/useDock'
import {createFrostArc} from '../scripts/frost-arc'
import {introWillPlay} from '../scripts/intro'

/**
 * Drives the frosted arc (scripts/frost-arc.ts). It is up while a menu is in use (the navigation, Lets Connect or Site
 * Controls), and it plays over every change of page. One pane does both, so a link clicked from an open menu changes
 * the page behind glass that is already there.
 */

// What the pointer can rest on to hold the frost.
const MENUS = '.site-nav, .dock, .about-panel'
// On the home page the About panel closes first, then the glass leaves.
const HOME_HOLD = 0.7

export default defineNuxtPlugin((nuxtApp) => {
  const router = useRouter()
  const {interacting} = useDock()
  const arc = createFrostArc()
  const html = document.documentElement
  const path = (value: string) => value.replace(/\/+$/, '') || '/'
  const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const homeDesktop = () => path(router.currentRoute.value.path) === '/' && !window.matchMedia('(max-width: 899px)').matches

  let paging = false // between a click on a link and the next page showing
  // A menu carried the pointer through a change of page. The new page shows clear until the pointer leaves the menu.
  let held = false
  let pointer: {x: number; y: number} | null = null
  const onMenu = () => !!pointer && !!document.elementFromPoint(pointer.x, pointer.y)?.closest(MENUS)

  function followMenus() {
    if (paging) return
    if (interacting.value && !held) {
      html.classList.remove('is-arcing')
      void arc.cover(reduced())
    } else {
      arc.uncover({delay: homeDesktop() && !held ? HOME_HOLD : 0, instant: reduced()})
    }
  }

  watch(interacting, (on) => {
    if (!on) held = false
    followMenus()
  })

  const track = (event: PointerEvent) => {
    pointer = event.pointerType === 'mouse' ? {x: event.clientX, y: event.clientY} : null
    if (held && !paging && !interacting.value && !onMenu()) held = false
  }
  window.addEventListener('pointermove', track, {passive: true})
  window.addEventListener('pointerdown', track, {passive: true})

  // Lifts the glass even if the next page never reports that it is ready.
  let safety: ReturnType<typeof setTimeout> | undefined
  const reveal = () => {
    clearTimeout(safety)
    if (!paging) return
    paging = false
    held = interacting.value || onMenu()
    arc.uncover({done: () => html.classList.remove('is-arcing')})
  }

  router.beforeResolve(async (to, from) => {
    // The first load has no page to leave, and a change of #anchor or ?query stays on the page.
    if (!from.matched.length) return
    if (path(to.path) === path(from.path)) return reveal()
    if (reduced()) return
    paging = true
    clearTimeout(safety)
    // Home has its own arc the first time, at the end of the intro.
    if (path(to.path) === '/' && introWillPlay()) return reveal()
    html.classList.add('is-arcing')
    await arc.cover()
  })

  router.afterEach((_to, _from, failure) => {
    // A cancelled navigation has another right behind it, which keeps the glass.
    if (isNavigationFailure(failure, NavigationFailureType.cancelled)) return
    if (failure) return reveal()
    safety = setTimeout(reveal, 2000)
  })
  router.onError(reveal)

  // The new page is in place. Give it two frames and a beat to paint behind the glass.
  nuxtApp.hook('page:finish', () => {
    requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(reveal, 120)))
  })

  // The same pane brings in a Journal post (JournalGrid.vue).
  return {provide: {frostArc: arc}}
})
