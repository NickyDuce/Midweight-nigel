<script setup lang="ts">
import {computed, onMounted, ref} from 'vue'
import gsap from 'gsap'
import {fetchSiteData} from '../lib/sanity'
import type {Project} from '../lib/content'
import {fallback} from '../data/fallback'
import {menuProjects} from '../data/home-projects'
import {useSlidingVisual} from '../composables/useSlidingVisual'

const config = useRuntimeConfig()

// Same key as the other pages, so the client shares one fetch when it moves between them.
const {data: cms} = await useAsyncData('site-data', () =>
  fetchSiteData(String(config.public.sanityProjectId), String(config.public.sanityDataset), String(config.public.sanityApiHost)),
)

const settings = computed(() => cms.value?.settings ?? fallback.settings)
const about = computed(() => cms.value?.about ?? fallback.about)
// The Work drop-down lists the same projects as the work page.
const projects = computed(() => menuProjects(cms.value?.projects))

// The See link opens one project for play: the first project in the Play category, or the first project.
const playProject = computed<Project>(
  () => projects.value.find((project) => project.categories.includes('Play')) ?? (projects.value[0] as Project),
)

// The preview box follows the pointer while the link is hovered. Its visual slides in and out (useSlidingVisual).
const preview = ref<HTMLElement | null>(null)
const {show, hide} = useSlidingVisual(preview)
let moveX: ReturnType<typeof gsap.quickTo> | undefined
let moveY: ReturnType<typeof gsap.quickTo> | undefined
let pointerOver = false
onMounted(() => {
  if (!preview.value) return
  gsap.set(preview.value, {xPercent: -50, yPercent: -50})
  moveX = gsap.quickTo(preview.value, 'x', {duration: 0.5, ease: 'power3.out'})
  moveY = gsap.quickTo(preview.value, 'y', {duration: 0.5, ease: 'power3.out'})
})

function reveal(x: number, y: number, jump: boolean) {
  const box = preview.value
  if (!box) return
  if (jump) gsap.set(box, {x, y})
  moveX?.(x)
  moveY?.(y)
  gsap.to(box, {opacity: 1, duration: 0.3})
  show(playProject.value)
}

function conceal() {
  if (preview.value) gsap.to(preview.value, {opacity: 0, duration: 0.3})
  hide()
}

// The pointer places the preview where it enters the link, then the preview follows the pointer.
function onSeeEnter(event: MouseEvent) {
  pointerOver = true
  reveal(event.clientX, event.clientY, true)
}
function onSeeMove(event: MouseEvent) {
  moveX?.(event.clientX)
  moveY?.(event.clientY)
}
function onSeeLeave() {
  pointerOver = false
  conceal()
}

// Keyboard focus has no pointer, so the preview sits to the right of the link instead.
function onSeeFocus(event: FocusEvent) {
  if (pointerOver) return
  const rect = (event.target as HTMLElement).getBoundingClientRect()
  reveal(rect.right + 60, rect.top + rect.height / 2, true)
}

// The Projects for Play paragraph is the About page's section of that name, so it is edited once, in Sanity.
const projectsForPlay = computed(() => {
  const section = about.value.sections?.find((s: {heading: string}) => s.heading === 'Projects for Play')
  return section?.paragraphs?.[0] ?? ''
})

// Providing and the testimonial are not Sanity fields yet, so they come from the fallback copy.
const contact = fallback.contact

// The Availability dot is the same asset as on the About page, from public/graphics.
const images = {
  dot: '/graphics/Availability Status _ available.svg',
}

useHead({
  title: computed(() => `Contact — ${settings.value.ownerShortName}`),
  meta: [{name: 'description', content: computed(() => about.value.intro)}],
})
</script>

<template>
  <main class="contact">
    <SiteNav :owner-name="settings.ownerShortName" current="contact" />

    <div class="contact-identity">
      <p class="contact-heading">{{ settings.ownerFullName }}</p>
      <p class="contact-status">
        <img class="contact-dot" :src="images.dot" alt="" />
        {{ settings.availabilityLabel }}
      </p>
    </div>

    <p class="contact-heading contact-providing-heading">Providing</p>
    <p class="contact-providing">
      <span v-for="(item, i) in contact.providing" :key="item" class="contact-providing-item">
        {{ item }}{{ i < contact.providing.length - 1 ? ',' : '' }}
      </span>
    </p>

    <p class="contact-heading contact-projects-heading">Projects for play</p>
    <div class="contact-projects">
      <p>{{ projectsForPlay }}</p>
      <p
        class="contact-faint contact-see"
        @mouseenter="onSeeEnter"
        @mousemove="onSeeMove"
        @mouseleave="onSeeLeave"
        @focusin="onSeeFocus"
        @focusout="conceal"
      >
        <NuxtLink :to="`/work/${playProject.slug}`">See →</NuxtLink>
      </p>
    </div>
    <div ref="preview" class="contact-see-preview" aria-hidden="true"></div>

    <p class="contact-heading contact-testimonial-heading">Testimonials</p>
    <div class="contact-testimonial">
      <p>“{{ contact.testimonial.quote }}”</p>
      <p class="contact-faint">— {{ contact.testimonial.name }}</p>
    </div>

    <p class="contact-email">
      <span class="contact-email-label">Email</span>
      <a class="contact-email-address" :href="`mailto:${settings.email}`">{{ settings.email }}</a>
    </p>

    <p class="contact-instagram">
      <span>Instagram</span>
      <span class="contact-faint">{{ settings.instagramHandle }}</span>
    </p>

  </main>
</template>
