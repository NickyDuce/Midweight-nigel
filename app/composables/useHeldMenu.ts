import {onBeforeUnmount, onMounted, type Ref} from 'vue'

// The bar, the shell's menus and the About panel, where the drop-down lives. A press or focus inside them keeps a held
// menu open.
const NAV_AREA = '.site-nav, .dock, .about-panel'

function isInside(node: EventTarget | null): boolean {
  return node instanceof Element && node.closest(NAV_AREA) !== null
}

/**
 * A drop-down that can be held open by a click. A held drop-down stays open until its label is clicked again,
 * Escape is pressed, or the pointer is pressed outside the navigation, the menus and the About panel.
 */
export function useHeldMenu(held: Ref<boolean>) {
  const toggle = () => {
    held.value = !held.value
  }
  const close = () => {
    held.value = false
  }

  const onKeydown = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || !held.value) return
    // Focus is taken off the navigation when the menu closes. Focus kept on its label would hold the panel open
    // through focus, so the panel would stay on screen.
    const hadFocus = isInside(document.activeElement)
    close()
    if (hadFocus && document.activeElement instanceof HTMLElement) document.activeElement.blur()
  }
  const onPointerdown = (event: PointerEvent) => {
    if (held.value && !isInside(event.target)) close()
  }

  onMounted(() => {
    document.addEventListener('keydown', onKeydown)
    document.addEventListener('pointerdown', onPointerdown)
  })
  onBeforeUnmount(() => {
    document.removeEventListener('keydown', onKeydown)
    document.removeEventListener('pointerdown', onPointerdown)
  })

  return {held, toggle, close}
}
