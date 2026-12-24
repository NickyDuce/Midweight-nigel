import {NavigationFailureType, isNavigationFailure} from 'vue-router'
import {createFrostArc} from '../scripts/frost-arc'
import {introWillPlay} from '../scripts/intro'

/** Plays the frosted arc (scripts/frost-arc.ts) over every change of page. */
export default defineNuxtPlugin((nuxtApp) => {
  const router = useRouter()
  const arc = createFrostArc()
  const path = (value: string) => value.replace(/\/+$/, '') || '/'

  // Lifts the glass even if the next page never reports that it is ready.
  let safety: ReturnType<typeof setTimeout> | undefined
  const reveal = () => {
    clearTimeout(safety)
    arc.reveal()
  }

  router.beforeResolve(async (to, from) => {
    // The first load has no page to leave, and a change of #anchor or ?query stays on the page.
    if (!from.matched.length) return
    // Home has its own arc the first time, at the end of the intro.
    if (path(to.path) === path(from.path) || (path(to.path) === '/' && introWillPlay())) return reveal()
    clearTimeout(safety)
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
})
