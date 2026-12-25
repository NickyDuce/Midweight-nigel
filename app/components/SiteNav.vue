<script setup lang="ts">
import {computed, ref, watch} from 'vue'
import {useNavMenus} from '../composables/useNavMenus'
import {useNavPanel} from '../composables/useNavPanel'

// The site navigation for the project, work, about, journal and contact pages: the bar only. Its drop-down opens in the About
// panel of the desktop shell (AboutPanel.vue), and the frost behind it is the shell's. The bar uses the home page's
// styles (home.css), so it is the same size and behaves the same wherever it appears.
const props = defineProps<{
  ownerName: string
  current: 'about' | 'work' | 'journal' | 'contact'
}>()

const navigation = ref<HTMLElement | null>(null)
const {workHeld: held, clickWork, closeWork, introOpen, onBarClick} = useNavMenus()
const {handlers} = useNavPanel()
const nav = handlers(navigation)

// The work route has no drop-down, so a hold from another page does not carry over.
watch(
  () => props.current,
  (current) => {
    if (current === 'work') closeWork()
  },
)

const workHeld = computed(() => held.value && props.current !== 'work')
</script>

<template>
  <header class="site-header">
    <nav
      ref="navigation"
      class="site-nav"
      :class="{'is-held': workHeld, 'is-intro-open': introOpen}"
      aria-label="Primary navigation"
      @pointerenter="nav.onPointerenter"
      @pointerleave="nav.onPointerleave"
      @focusin="nav.onFocusin"
      @focusout="nav.onFocusout"
    >
      <SiteBar :owner-name="ownerName" @click="onBarClick">
        <NuxtLink to="/about" class="stagger-link" :class="{'is-current': current === 'about'}"><StaggerText text="About," /></NuxtLink>
        <NuxtLink to="/work" class="nav-work-link stagger-link" :class="{'is-current': current === 'work'}"><StaggerText text="Work," /></NuxtLink>
        <button
          v-if="current !== 'work'"
          type="button"
          class="nav-work stagger-link"
          :aria-expanded="workHeld"
          :aria-controls="workHeld ? 'work-panel' : undefined"
          @click="clickWork"
        ><StaggerText text="Work," /></button>
        <NuxtLink to="/journal" class="stagger-link" :class="{'is-current': current === 'journal'}"><StaggerText text="Journal" /></NuxtLink>
      </SiteBar>
    </nav>
  </header>
</template>
