/*
 * Multi Step Form (Receipt), from Osmo Supply. The logic is the resource's own. What changed for this site: it takes one
 * root element, it is typed, it returns a function that removes its listeners (the site changes page without reloading),
 * and it can tell the caller when the step changes. The resource's hooks for Osmo's Live Form Validation, and its
 * handling of <select> fields, are left out, as the form uses neither. The markup is ContactForm.vue and the styles are
 * contact.css.
 */

import gsap from 'gsap'
import {SplitText} from 'gsap/SplitText'
import {CustomEase} from 'gsap/CustomEase'

type Field = HTMLInputElement

export function initStepForm(root: HTMLElement, onStep?: (step: HTMLElement) => void): () => void {
  gsap.registerPlugin(SplitText, CustomEase)
  CustomEase.create('osmo', 'M0,0 C0.625,0.05 0,1 1,1')

  let reduceMotion = false
  const media = gsap.matchMedia()
  media.add('(prefers-reduced-motion: reduce)', () => {
    reduceMotion = true

    return () => {
      reduceMotion = false
    }
  })

  const autoAdvance: boolean = false // move on by itself once a single choice is picked

  const form = root.querySelector('form')
  const steps = [...root.querySelectorAll<HTMLElement>('[data-step-form-step]')]
  const lineBlueprints = [...root.querySelectorAll<HTMLElement>('[data-step-form-line]')]
  const currentCounts = root.querySelectorAll('[data-step-form-current]')
  const totalCounts = root.querySelectorAll('[data-step-form-total]')
  const answerFallbacks = answersIn(root).map((answer) => answer.textContent)
  if (!form || !steps.length) return () => media.revert()

  const listeners = new AbortController()
  const {signal} = listeners

  const fieldSelector = "input:not([type='hidden'], [type='submit'], [type='button']), select, textarea"

  const lines = lineBlueprints.flatMap((blueprint) => {
    const copies = steps
      .filter((step) => step.getAttribute('data-step-form-step'))
      .map((step) => {
        const element = blueprint.cloneNode(true) as HTMLElement
        const label = element.querySelector('[data-step-form-line-label]')
        const value = element.querySelector('[data-step-form-line-value]')

        if (label) label.textContent = step.getAttribute('data-step-form-step')
        blueprint.before(element)

        return {
          element,
          value,
          emptyText: value?.textContent,
          button: element.querySelector<HTMLButtonElement>('[data-step-form-line-button]'),
          index: steps.indexOf(step),
        }
      })

    blueprint.remove()

    return copies
  })

  let activeIndex = 0
  let furthestIndex = 0
  let activeTl: gsap.core.Timeline | null = null
  let advanceCall: gsap.core.Tween | null = null
  let isInUse = false

  form.noValidate = true

  steps.forEach((step, index) => {
    const question = step.querySelector('[data-step-form-question]')
    if (!question) return

    question.id = question.id || `step-form-question-${index}`
    step.setAttribute('aria-labelledby', question.id)

    fieldsOf(step)
      .filter((field) => field.type !== 'radio' && field.type !== 'checkbox')
      .filter((field) => !field.labels?.length && !field.hasAttribute('aria-label'))
      .forEach((field) => field.setAttribute('aria-labelledby', question.id))
  })

  function answersIn(element: Element) {
    return [...element.querySelectorAll('[data-step-form-answer]')]
  }

  function fieldsOf(step: Element) {
    return [...step.querySelectorAll<Field>(fieldSelector)]
  }

  function isValid(field: Field) {
    return field.checkValidity()
  }

  function firstInvalidField(step: Element) {
    return fieldsOf(step).find((field) => !isValid(field))
  }

  function choiceTextOf(field: Field) {
    const label = field.labels?.[0]?.cloneNode(true) as HTMLElement | undefined
    if (!label) return field.value

    label.querySelector('[data-step-form-key]')?.remove()

    return label.textContent?.trim() ?? ''
  }

  function valueOf(step: Element) {
    return fieldsOf(step)
      .map((field) => {
        if (field.type === 'radio' || field.type === 'checkbox') return field.checked ? choiceTextOf(field) : ''

        return field.value.trim()
      })
      .filter(Boolean)
      .join(', ')
  }

  function pad(number: number) {
    return String(number).padStart(2, '0')
  }

  function print(element: Element) {
    gsap.fromTo(element, {
      clipPath: 'inset(0% 100% 0% 0%)',
    }, {
      clipPath: 'inset(0% 0% 0% 0%)',
      duration: 0.4,
      ease: 'steps(8)',
      clearProps: 'clipPath',
    })
  }

  function updateAnswers() {
    answersIn(root).forEach((answer, index) => {
      const field = form!.elements.namedItem(answer.getAttribute('data-step-form-answer') ?? '') as Field | null
      const value = field ? field.value.trim() : ''

      answer.textContent = value || (answerFallbacks[index] ?? '')
    })
  }

  function updateLines() {
    lines.forEach(({element, value, emptyText, button, index}) => {
      const answer = valueOf(steps[index]!)
      const isCurrent = index === activeIndex

      element.setAttribute('data-step-form-line-status', isCurrent ? 'current' : answer ? 'answered' : 'empty')

      if (button) {
        button.disabled = index > furthestIndex
        button.setAttribute('aria-current', isCurrent ? 'step' : 'false')
      }

      const text = answer || (emptyText ?? '')
      if (!value || value.textContent === text) return

      value.textContent = text
      if (answer && !reduceMotion) print(value)
    })
  }

  function updateStatus(leavingStep?: HTMLElement | null) {
    steps.forEach((step, index) => {
      const isActive = index === activeIndex

      if (step !== leavingStep) step.setAttribute('data-step-form-status', isActive ? 'active' : 'inactive')
      step.inert = !isActive
    })

    currentCounts.forEach((count) => (count.textContent = pad(activeIndex + 1)))
    root.style.setProperty('--step-progress', String(activeIndex / (steps.length - 1 || 1)))
    updateLines()
  }

  function buttonOf(step: Element) {
    return step.querySelector<HTMLButtonElement>("[data-submit], [type='submit'], button:not([data-step-form-prev])")
  }

  function focusStep(step: HTMLElement) {
    const fields = fieldsOf(step)
    const target = fields.find((field) => field.checked) || fields[0] || buttonOf(step)

    target?.focus({preventScroll: true})
  }

  function splitQuestion(step: HTMLElement) {
    const question = step.querySelector<HTMLElement>('[data-step-form-question]')
    if (!question) return {lines: [] as Element[], revert: () => {}}

    const html = question.innerHTML

    answersIn(question).forEach((answer) => {
      const textAfter = answer.nextSibling
      if (!textAfter?.textContent) return

      const punctuation = textAfter.textContent.match(/^\S*/)?.[0] ?? ''

      answer.textContent += punctuation
      textAfter.textContent = textAfter.textContent.slice(punctuation.length)
    })

    const split = SplitText.create(question, {
      type: 'lines',
      mask: 'lines',
    })

    function revert() {
      split.revert()
      question!.innerHTML = html
    }

    return {lines: split.lines as Element[], revert}
  }

  function transition(fromStep: HTMLElement, toStep: HTMLElement, direction: number) {
    const fromSplit = splitQuestion(fromStep)
    const toSplit = splitQuestion(toStep)
    const fromParts = fromStep.querySelectorAll('[data-step-form-reveal]')
    const toParts = toStep.querySelectorAll('[data-step-form-reveal]')

    const tl = gsap.timeline({
      onComplete: () => {
        fromSplit.revert()
        toSplit.revert()
        gsap.set([...fromParts, ...toParts], {
          clearProps: 'all',
        })
        fromStep.setAttribute('data-step-form-status', 'inactive')
      },
    })

    tl.to(fromSplit.lines, {
      yPercent: -100 * direction,
      duration: 0.4,
      ease: 'power2.in',
      stagger: 0.05,
    })
      .to(fromParts, {
        opacity: 0,
        yPercent: -25 * direction,
        duration: 0.3,
        ease: 'power2.in',
        stagger: 0.05,
      }, '<')
      .fromTo(toSplit.lines, {
        yPercent: 100 * direction,
      }, {
        yPercent: 0,
        duration: 0.7,
        ease: 'osmo',
        stagger: 0.05,
      }, '<+=0.3')
      .fromTo(toParts, {
        opacity: 0,
        yPercent: 25 * direction,
      }, {
        opacity: 1,
        yPercent: 0,
        duration: 0.6,
        ease: 'osmo',
        stagger: 0.05,
      }, '<+=0.15')

    return tl
  }

  function goTo(index: number) {
    if (index === activeIndex || index < 0 || index >= steps.length) return

    advanceCall?.kill()
    if (activeTl) activeTl.progress(1).kill()

    const fromStep = steps[activeIndex]!
    const toStep = steps[index]!
    const direction = index > activeIndex ? 1 : -1

    activeIndex = index
    furthestIndex = Math.max(furthestIndex, index)

    updateAnswers()
    updateStatus(reduceMotion ? null : fromStep)
    onStep?.(toStep)
    focusStep(toStep)

    activeTl = reduceMotion ? null : transition(fromStep, toStep, direction)
  }

  function validate(step: HTMLElement) {
    const invalidField = firstInvalidField(step)
    if (!invalidField) return true

    invalidField.setAttribute('aria-invalid', 'true')
    invalidField.reportValidity()
    invalidField.dispatchEvent(new Event('blur'))

    if (!reduceMotion) {
      gsap.fromTo(invalidField.closest('[data-step-form-reveal]') || invalidField, {
        xPercent: 0,
      }, {
        keyframes: {
          xPercent: [-2, 2, -1, 1, 0],
        },
        duration: 0.4,
        ease: 'none',
      })
    }

    return false
  }

  function advanceTo(index: number) {
    if (!validate(steps[activeIndex]!)) return

    const invalidIndex = steps.findIndex((step, stepIndex) => stepIndex < index && firstInvalidField(step))

    goTo(invalidIndex === -1 ? index : invalidIndex)
  }

  function next() {
    advanceTo(Math.max(furthestIndex, activeIndex + 1))
  }

  function queueNext() {
    advanceCall?.kill()
    advanceCall = gsap.delayedCall(0.35, next)
  }

  root.querySelectorAll('[data-step-form-next]').forEach((button) => {
    button.addEventListener('click', next, {signal})
  })

  root.querySelectorAll('[data-step-form-prev]').forEach((button) => {
    button.addEventListener('click', () => goTo(activeIndex - 1), {signal})
  })

  lines.forEach(({button, index}) => {
    button?.addEventListener('click', () => {
      if (index > activeIndex) advanceTo(index)
      else goTo(index)
    }, {signal})
  })

  root.addEventListener('click', (event) => {
    const radio = (event.target as Element).closest("input[type='radio']")

    if (autoAdvance && radio && event.detail > 0 && steps[activeIndex]!.contains(radio)) queueNext()
  }, {signal})

  root.addEventListener('input', () => {
    fieldsOf(steps[activeIndex]!)
      .filter((field) => field.hasAttribute('aria-invalid') && isValid(field))
      .forEach((field) => field.removeAttribute('aria-invalid'))
  }, {signal})

  document.addEventListener('focusin', (event) => {
    isInUse = root.contains(event.target as Node)
  }, {signal})

  document.addEventListener('keydown', (event) => {
    const step = steps[activeIndex]!
    const target = event.target as HTMLElement
    const isLastStep = activeIndex === steps.length - 1
    const isClickedAway = isInUse && target === document.body && step.checkVisibility()

    if (!root.contains(target) && !isClickedAway) return

    if (event.key === 'Enter') {
      if (isLastStep && step.contains(target)) return
      if (target.tagName === 'TEXTAREA' && !event.metaKey && !event.ctrlKey) return

      event.stopPropagation()
      if (target.closest('button')) return

      event.preventDefault()

      if (isLastStep && isClickedAway) buttonOf(step)?.click()
      else next()

      return
    }

    const isTyping = target.matches("input:not([type='radio']):not([type='checkbox']), textarea, select")
    if (isTyping || event.metaKey || event.ctrlKey || event.altKey || event.key.length !== 1) return

    const key = [...step.querySelectorAll('[data-step-form-key]')].find((element) => {
      return element.textContent?.trim().toLowerCase() === event.key.toLowerCase()
    })
    if (!key) return

    const input = key.closest('label')?.querySelector('input')
    if (!input) return

    event.preventDefault()
    input.click()
    input.focus({preventScroll: true})

    if (input.type === 'radio' && autoAdvance) queueNext()
  }, {capture: true, signal})

  root.addEventListener('submit', (event) => {
    const invalidIndex = steps.findIndex((step) => firstInvalidField(step))
    if (invalidIndex === -1) return

    event.preventDefault()
    event.stopImmediatePropagation()

    goTo(invalidIndex)
    validate(steps[invalidIndex]!)
  }, {capture: true, signal})

  totalCounts.forEach((count) => (count.textContent = pad(steps.length)))

  updateAnswers()
  updateStatus()

  return () => {
    listeners.abort()
    advanceCall?.kill()
    activeTl?.progress(1).kill()
    media.revert()
  }
}
