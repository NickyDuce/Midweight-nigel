import {computed} from 'vue'
import {useNavPanel} from './useNavPanel'

/**
 * The two vertical menus of the desktop shell: Lets Connect at the top right and Site Controls at the bottom right
 * (DockMenu.vue). Each reports whether it is open. Together with the navigation bar, any of them open means the shell
 * is "interacting": the frost shows, the About panel comes up and the footer turns white.
 */
export type DockName = 'connect' | 'controls'

export function useDock() {
  const state = useState<Record<DockName, boolean>>('dock-open', () => ({connect: false, controls: false}))
  const {open: navOpen} = useNavPanel()

  const menuOpen = computed(() => state.value.connect || state.value.controls)
  const interacting = computed(() => navOpen.value || menuOpen.value)

  function setOpen(name: DockName, value: boolean) {
    state.value[name] = value
  }

  return {menuOpen, interacting, setOpen}
}
