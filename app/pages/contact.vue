<script setup lang="ts">
import {computed} from 'vue'
import {fetchSiteData} from '../lib/sanity'
import {fallback} from '../data/fallback'

const config = useRuntimeConfig()

// Same key as the other pages, so the client shares one fetch when it moves between them.
const {data: cms} = await useAsyncData('site-data', () =>
  fetchSiteData(String(config.public.sanityProjectId), String(config.public.sanityDataset), String(config.public.sanityApiHost)),
)

const settings = computed(() => cms.value?.settings ?? fallback.settings)
const about = computed(() => cms.value?.about ?? fallback.about)
const endpoint = String(config.public.contactEndpoint ?? '')

useHead({
  title: computed(() => `Contact — ${settings.value.ownerShortName}`),
  meta: [{name: 'description', content: computed(() => about.value.intro)}],
})
</script>

<template>
  <main class="contact">
    <SiteNav :owner-name="settings.ownerShortName" current="contact" />

    <div class="contact-body">
      <ContactForm :email="settings.email" :owner-name="settings.ownerShortName" :endpoint="endpoint" />
    </div>
  </main>
</template>
