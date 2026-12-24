<script setup lang="ts">
import {computed} from 'vue'
import type {Project, Track} from '../lib/content'
import {fallback} from '../data/fallback'
import {useDock} from '../composables/useDock'

// The shell, on every page. At 900 px and wider it is the desktop shell: the frost, the Lets Connect and Site Controls
// menus at the right, the About panel above the Site Controls menu (home page only), and the footer line. It lies over
// the page and under the navigation bar and the intro. Below 900 px the desktop shell is hidden (mobile.css), and
// MobileShell.vue takes its place.
const props = defineProps<{
  settings: Pick<typeof fallback.settings, 'ownerShortName' | 'email' | 'copyright' | 'instagramHandle' | 'linkedinUrl'>
  intro: string
  tracks: Track[]
  projects: Project[]
}>()

const {interacting} = useDock()

// The About panel belongs to the home page. On the other pages the navigation still raises the frost and turns the
// footer white, but the panel stays hidden.
const route = useRoute()
const aboutOpen = computed(() => interacting.value && route.path === '/')

// A project page ends with its own copyright line, so the shell's fixed footer is left off it.
const onProject = computed(() => /^\/work\/[^/]+/.test(route.path))

// Contact shows the email address in the footer.
const onContact = computed(() => route.path.replace(/\/+$/, '') === '/contact')

// Site Controls holds one item: the music player's pill.
const controlItems = [{width: 140}]
</script>

<template>
  <div class="shell">
    <div class="nav-veil" :class="{'is-shown': interacting, 'has-panel': route.path === '/'}" aria-hidden="true"></div>

    <div class="shell-frame">
      <ConnectMenu :settings="settings" media="(min-width: 900px)" :bridge="false" />

      <AboutPanel :open="aboutOpen" :intro="intro" :projects="projects" />

      <DockMenu
        name="controls"
        label="Site Controls"
        direction="up"
        :items="controlItems"
        media="(min-width: 900px)"
        :bridge="false"
      >
        <template #item>
          <MusicPlayer :tracks="tracks" />
        </template>
      </DockMenu>

      <SiteFooter v-if="!onProject" :copyright="settings.copyright" :name="settings.ownerShortName" :light="interacting" :email="onContact ? settings.email : ''" />
    </div>
  </div>

  <MobileShell :settings="settings" :tracks="tracks" />
</template>
