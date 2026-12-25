<script setup lang="ts">
import {computed, onBeforeUnmount, onMounted, ref} from 'vue'
import gsap from 'gsap'
import {initStepForm} from '../scripts/step-form'
import {initMagnetic} from '../scripts/magnetic'
import {setDirectionalHover} from '../scripts/directional-hover'
import {mountReceiptGoo} from '../scripts/receipt-goo'
import type {Testimonial} from '../lib/content'

// The enquiry form on /contact: six steps with a receipt that fills in (Figma frame 206:839, components 208:114). The behaviour is
// scripts/step-form.ts, which drives this markup through its data- attributes, and the styles are contact.css.
const props = defineProps<{
  email: string
  ownerName: string
  /** Where to POST the enquiry as JSON. With none, Send opens the visitor's email app with the answers filled in. */
  endpoint?: string
  /** Client quotes for the box under the receipt (desktop). */
  quotes?: Testimonial[]
}>()

const projectTypes = ['Website', 'Brand identity', 'Campaign', 'Something else']
const services = ['Strategy', 'Design', 'Development', 'Motion']
const budgets = ['Under $6k', '$6k to $15k', '$15k to $30k', '$30k or more']
const KEYS = ['A', 'B', 'C', 'D']

const root = ref<HTMLElement | null>(null)
const ready = ref(false)
const status = ref<'idle' | 'sending' | 'sent' | 'mailed' | 'failed'>('idle')

const statusText = computed(() => {
  if (status.value === 'sending') return 'Sending…'
  if (status.value === 'sent') return 'Sent. Thank you, we’ll be in touch.'
  if (status.value === 'mailed') return `Your email app should open with your answers ready to send. If it doesn’t, email ${props.email}.`
  if (status.value === 'failed') return `That didn’t send. Please try again, or email ${props.email}.`
  return ''
})

async function submit(event: Event) {
  if (status.value === 'sending' || status.value === 'sent') return
  const data = new FormData(event.target as HTMLFormElement)
  const value = (name: string) => String(data.get(name) ?? '').trim()
  const enquiry = {
    name: value('name'),
    project: value('project'),
    services: services.map((service) => value(`services-${service.toLowerCase()}`)).filter(Boolean).join(', '),
    budget: value('budget'),
    email: value('email'),
  }

  if (!props.endpoint) {
    const body = [
      `Name: ${enquiry.name}`,
      `Project: ${enquiry.project}`,
      `Services: ${enquiry.services || 'Not sure yet'}`,
      `Budget: ${enquiry.budget}`,
      `Email: ${enquiry.email}`,
    ].join('\n')
    status.value = 'mailed'
    window.location.href = `mailto:${props.email}?subject=${encodeURIComponent(`Project enquiry from ${enquiry.name}`)}&body=${encodeURIComponent(body)}`
    return
  }

  status.value = 'sending'
  try {
    const response = await fetch(props.endpoint, {
      method: 'POST',
      headers: {'Content-Type': 'application/json', Accept: 'application/json'},
      body: JSON.stringify(enquiry),
    })
    status.value = response.ok ? 'sent' : 'failed'
  } catch {
    status.value = 'failed'
  }
}

// A string, because the browser reads a noscript's content as text, which template elements do not hydrate against.
const noScript = computed(() => {
  const address = props.email.replace(/[<>"'&]/g, '')
  return `<p class="step-form__description">This form needs JavaScript. Email <a href="mailto:${address}">${address}</a> instead.</p>`
})

const cleanups: Array<() => void> = []

onMounted(() => {
  const el = root.value
  if (!el) return

  // On mobile the receipt follows the current step, as in the Figma screens, so the column takes that step's height.
  // Desktop keeps the tallest, so nothing moves beside the receipt.
  const stage = el.querySelector<HTMLElement>('.step-form__stage')!
  const mobile = window.matchMedia('(max-width: 899px)')
  let current = el.querySelector<HTMLElement>('[data-step-form-step]')!
  const fit = () => {
    if (!mobile.matches) {
      stage.style.height = ''
      return
    }
    const height = current.offsetHeight
    // Shrinking waits for the step that is leaving to fade out.
    stage.style.transitionDelay = height < stage.offsetHeight ? '0.3s' : '0s'
    stage.style.height = `${height}px`
  }
  const sizes = new ResizeObserver(fit)
  el.querySelectorAll('[data-step-form-step]').forEach((step) => sizes.observe(step))
  mobile.addEventListener('change', fit)
  cleanups.push(() => {
    sizes.disconnect()
    mobile.removeEventListener('change', fit)
  })

  // A step that is coming back may still hold the pull and the hover from the press that left it.
  cleanups.push(
    initStepForm(el, (step) => {
      current = step
      fit()
      if (mobile.matches && el.getBoundingClientRect().top < 0) window.scrollTo({top: 0, behavior: 'smooth'})

      const magnets = step.querySelectorAll('[data-magnetic-strength], [data-magnetic-inner-target]')
      gsap.killTweensOf(magnets)
      gsap.set(magnets, {x: 0, y: 0})
      step.querySelectorAll('.is-hot').forEach((hot) => hot.classList.remove('is-hot'))
    }),
  )
  ready.value = true

  // Directional hover, set up after the script has made the receipt's lines.
  const listeners = new AbortController()
  el.querySelectorAll<HTMLElement>('.step-form__hover').forEach((target) => {
    target.addEventListener('pointerenter', (event) => setDirectionalHover(target, event, true), {signal: listeners.signal})
    target.addEventListener('pointerleave', (event) => setDirectionalHover(target, event, false), {signal: listeners.signal})
  })
  cleanups.push(() => listeners.abort())

  // Magnetic pull is motion, so it waits for reduced motion. The receipt's is the liquid one.
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    cleanups.push(initMagnetic(el), mountReceiptGoo(el.querySelector<HTMLElement>('.step-form__receipt')!))
  }
})

onBeforeUnmount(() => cleanups.splice(0).forEach((stop) => stop()))
</script>

<template>
  <div ref="root" data-step-form-init class="step-form" :class="{'is-ready': ready}">
    <form name="project-enquiry" aria-label="Project enquiry" class="step-form__form" @submit.prevent="submit">
      <div class="step-form__layout">
        <div class="step-form__stage">
          <div data-step-form-step="Name" role="group" class="step-form__step">
            <div class="step-form__head">
              <h1 data-step-form-question class="step-form__question">Nigel here. What’s<br>your name?</h1>
            </div>
            <div data-step-form-reveal class="step-form__field">
              <input autocomplete="given-name" name="name" placeholder="Type your name" type="text" required class="step-form__input">
              <button data-step-form-next data-magnetic-strength="20" data-magnetic-strength-inner="10" type="button" aria-label="Next question" class="step-form__arrow step-form__hover">
                <svg data-magnetic-inner-target xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" aria-hidden="true" class="step-form__arrow-icon"><path d="M5 12H19M13 6L19 12L13 18" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"></path></svg>
              </button>
            </div>
          </div>

          <div data-step-form-step="Project" role="group" class="step-form__step">
            <div class="step-form__head">
              <h2 data-step-form-question class="step-form__question"><span>Nice to meet you, </span><span data-step-form-answer="name">friend</span><span>. What are we building?</span></h2>
            </div>
            <div data-step-form-reveal class="step-form__choices">
              <label v-for="(type, i) in projectTypes" :key="type" class="step-form__choice step-form__hover" data-magnetic-strength="12">
                <input type="radio" name="project" required :value="type" class="step-form__choice-input">
                <span data-step-form-key class="step-form__key">{{ KEYS[i] }}</span>
                <span class="step-form__choice-label">{{ type }}</span>
              </label>
            </div>
            <div data-step-form-reveal class="step-form__actions">
              <button data-step-form-next data-magnetic-strength="24" data-magnetic-strength-inner="12" type="button" class="step-form__button step-form__hover"><span data-magnetic-inner-target>Next</span></button>
              <button data-step-form-prev data-magnetic-strength="16" type="button" class="step-form__back">Back</button>
            </div>
          </div>

          <div data-step-form-step="Services" role="group" class="step-form__step">
            <div class="step-form__head">
              <h2 data-step-form-question class="step-form__question">How can I help<br>boss?</h2>
              <p data-step-form-reveal class="step-form__description">Pick as many as you like.</p>
            </div>
            <div data-step-form-reveal class="step-form__choices">
              <label v-for="(service, i) in services" :key="service" class="step-form__choice step-form__hover" data-magnetic-strength="12">
                <input type="checkbox" :name="`services-${service.toLowerCase()}`" :value="service" class="step-form__choice-input">
                <span data-step-form-key class="step-form__key">{{ KEYS[i] }}</span>
                <span class="step-form__choice-label">{{ service }}</span>
              </label>
            </div>
            <div data-step-form-reveal class="step-form__actions">
              <button data-step-form-next data-magnetic-strength="24" data-magnetic-strength-inner="12" type="button" class="step-form__button step-form__hover"><span data-magnetic-inner-target>Next</span></button>
              <button data-step-form-prev data-magnetic-strength="16" type="button" class="step-form__back">Back</button>
            </div>
          </div>

          <div data-step-form-step="Budget" role="group" class="step-form__step">
            <div class="step-form__head">
              <h2 data-step-form-question class="step-form__question">Roughly what budget do you have in mind?</h2>
            </div>
            <div data-step-form-reveal class="step-form__choices">
              <label v-for="(budget, i) in budgets" :key="budget" class="step-form__choice step-form__hover" data-magnetic-strength="12">
                <input type="radio" name="budget" required :value="budget" class="step-form__choice-input">
                <span data-step-form-key class="step-form__key">{{ KEYS[i] }}</span>
                <span class="step-form__choice-label">{{ budget }}</span>
              </label>
            </div>
            <div data-step-form-reveal class="step-form__actions">
              <button data-step-form-next data-magnetic-strength="24" data-magnetic-strength-inner="12" type="button" class="step-form__button step-form__hover"><span data-magnetic-inner-target>Next</span></button>
              <button data-step-form-prev data-magnetic-strength="16" type="button" class="step-form__back">Back</button>
            </div>
          </div>

          <div data-step-form-step="Email" role="group" class="step-form__step">
            <div class="step-form__head">
              <h2 data-step-form-question class="step-form__question">Sweet, how can I reach you?</h2>
            </div>
            <div data-step-form-reveal class="step-form__field">
              <input autocomplete="email" name="email" placeholder="Type your email" type="email" required class="step-form__input">
              <button data-step-form-next data-magnetic-strength="20" data-magnetic-strength-inner="10" type="button" aria-label="Next question" class="step-form__arrow step-form__hover">
                <svg data-magnetic-inner-target xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" aria-hidden="true" class="step-form__arrow-icon"><path d="M5 12H19M13 6L19 12L13 18" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"></path></svg>
              </button>
            </div>
            <div data-step-form-reveal class="step-form__actions">
              <button data-step-form-prev data-magnetic-strength="16" type="button" class="step-form__back">Back</button>
            </div>
          </div>

          <div data-step-form-step role="group" class="step-form__step">
            <div class="step-form__head">
              <h2 data-step-form-question class="step-form__question"><span>That’s everything, </span><span data-step-form-answer="name">friend</span><span>. Check your receipt and send it over.</span></h2>
            </div>
            <div data-step-form-reveal class="step-form__actions">
              <button type="submit" data-magnetic-strength="24" data-magnetic-strength-inner="12" class="step-form__button step-form__hover" :disabled="status === 'sending' || status === 'sent'"><span data-magnetic-inner-target>Send enquiry</span></button>
              <button data-step-form-prev data-magnetic-strength="16" type="button" class="step-form__back">Back</button>
            </div>
            <p role="status" class="step-form__description step-form__status">{{ statusText }}</p>
          </div>
        </div>

        <div class="step-form__side">
          <div class="step-form__receipt">
            <div class="step-form__receipt-head">
              <p class="step-form__receipt-label">Your answers</p>
              <p class="step-form__receipt-label"><span>Step </span><span data-step-form-current>01</span><span>/</span><span data-step-form-total>06</span></p>
            </div>
            <ol class="step-form__list">
              <li data-step-form-line class="step-form__line">
                <button data-step-form-line-button type="button" class="step-form__line-button step-form__hover">
                  <span data-step-form-line-label class="step-form__line-label">Name</span>
                  <span class="step-form__line-dots"></span>
                  <span data-step-form-line-value class="step-form__line-value">—</span>
                </button>
              </li>
            </ol>
            <div class="step-form__receipt-foot">
              <p class="step-form__receipt-label">© 2026 {{ ownerName }}</p>
            </div>
          </div>
          <div v-if="quotes?.length" class="step-form__quotes">
            <QuoteLoop :quotes="quotes" />
          </div>
        </div>
      </div>
      <noscript v-html="noScript"></noscript>
    </form>
  </div>
</template>
