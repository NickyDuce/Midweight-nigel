<script setup lang="ts">
import {computed} from 'vue'
import {fallback} from '../data/fallback'
import {useTestimonials} from '../composables/useTestimonials'

const config = useRuntimeConfig()

const {data: cms} = await useSiteData()

const settings = computed(() => cms.value?.settings ?? fallback.settings)
const about = computed(() => cms.value?.about ?? fallback.about)
const quotes = useTestimonials(() => cms.value?.testimonials)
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
      <ContactForm :email="settings.email" :owner-name="settings.ownerShortName" :endpoint="endpoint" :quotes="quotes" />
    </div>
  </main>
</template>
