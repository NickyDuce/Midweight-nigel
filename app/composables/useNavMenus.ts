import {onBeforeUnmount, onMounted, toRef} from 'vue'
import {useHeldMenu} from './useHeldMenu'
import {useNavPanel} from './useNavPanel'

/**
 * The navigation's menus.
 *
 * Work opens the project list in the About panel at the bottom right, on hover or on click, on wide screens only. A click holds
 * the list open; a click on Work while it is held goes to the work collection page. Below 900 px the Work label is a
 * link to the work page instead, because a hover does not exist on touch screens.
 *
 * The intro (the About copy) opens when the bar is tapped and closes on a second tap, on a tap outside the navigation,
 * or on Escape. It is used on narrow screens only.
 */
export function useNavMenus() {
  const {panel} = useNavPanel()

  // Each page has one navigation, so a hold or hover left over from the page before is cleared here.
  Object.assign(panel.value, {
    work: false,
    intro: false,
    hovering: false,
    focusNav: false,
  })

  const work = useHeldMenu(toRef(panel.value, 'work'))
  const intro = useHeldMenu(toRef(panel.value, 'intro'))

  // A Work list held on a wide screen closes when the window narrows, since its button is hidden below 900 px.
  let narrow: MediaQueryList | null = null
  const syncNarrow = () => {
    if (!narrow) return
    panel.value.narrow = narrow.matches
    if (narrow.matches) work.close()
  }
  onMounted(() => {
    narrow = window.matchMedia('(max-width: 899px)')
    syncNarrow()
    narrow.addEventListener('change', syncNarrow)
  })
  onBeforeUnmount(() => narrow?.removeEventListener('change', syncNarrow))

  // The first click holds the list open. A click while it is held goes to the work collection page.
  const clickWork = () => {
    if (work.held.value) navigateTo('/work')
    else work.toggle()
  }

  // Links do their own job. On narrow screens the rest of the bar, the menu toggle included, opens or closes the
  // intro. Under 900 px the Work button is hidden, so the toggle is the only button a tap can reach here.
  const onBarClick = (event: MouseEvent) => {
    if (!panel.value.narrow) return
    if (event.target instanceof Element && event.target.closest('a')) return
    intro.toggle()
  }

  return {
    workHeld: work.held,
    clickWork,
    closeWork: work.close,
    introOpen: intro.held,
    onBarClick,
  }
}
