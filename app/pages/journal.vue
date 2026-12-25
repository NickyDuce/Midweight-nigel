<script setup lang="ts">
import {computed} from 'vue'
import {fallback} from '../data/fallback'
import type {JournalPost} from '../lib/content'

const {data: cms} = await useSiteData()
const settings = computed(() => cms.value?.settings ?? fallback.settings)

// The Journal is its own collection in Sanity, apart from the projects.
const posts = computed<JournalPost[]>(() => cms.value?.journal ?? [])

useHead({
  title: computed(() => `Journal — ${settings.value.ownerShortName}`),
  meta: [{name: 'description', content: 'A visual journal of work in progress, studies and notes.'}],
})
</script>

<template>
  <main class="journal">
    <SiteNav :owner-name="settings.ownerShortName" current="journal" />
    <h1 class="journal-title">Journal</h1>
    <JournalGrid :posts="posts" />
  </main>
</template>
