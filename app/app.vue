<script setup lang="ts">
import {computed} from 'vue'
import {fallback} from './data/fallback'
import {menuProjects} from './data/home-projects'

// Base page settings from the old layout: body type and colour.
useHead({
  bodyAttrs: {
    class: 'bg-white font-sans font-light text-xs leading-snug text-black antialiased',
  },
})

// The site-wide data for the shell: the menus, the About panel and the footer.
const {data: cms} = await useSiteData()
const settings = computed(() => cms.value?.settings ?? fallback.settings)
const about = computed(() => cms.value?.about ?? fallback.about)
const tracks = computed(() => cms.value?.tracks ?? [])
const projects = computed(() => menuProjects(cms.value?.projects))
</script>

<template>
  <NuxtPage />
  <SiteShell :settings="settings" :intro="about.intro" :tracks="tracks" :projects="projects" />
</template>
