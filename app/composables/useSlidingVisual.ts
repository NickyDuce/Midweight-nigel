import {onBeforeUnmount, type Ref} from 'vue'
import gsap from 'gsap'
import type {Project} from '../lib/content'
import {toneFor, type Category} from '../data/home-projects'

/**
 * A project's visual that slides in and out of a box, from Osmo's image follower. Showing a project slides
 * its visual up from the bottom of the box; the visual it replaces slides out at the top. Hiding slides the
 * current visual out. The box needs overflow hidden, which is the mask. A project's cover is used when it has
 * one; otherwise the box is filled with its category's tone.
 */
export function useSlidingVisual(stage: Ref<HTMLElement | null>) {
  let current: HTMLElement | null = null

  const duration = () => (window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 0.5)

  function layerFor(project: Project): HTMLElement {
    const layer = document.createElement('div')
    layer.className = 'work-visual-layer'
    layer.dataset.slug = project.slug
    const cover = project.cover
    if (cover) {
      const image = document.createElement('img')
      image.src = cover.src
      image.srcset = cover.srcset
      image.sizes = '85px'
      image.alt = ''
      layer.appendChild(image)
    } else {
      layer.style.background = toneFor((project.categories[0] ?? '') as Category) ?? 'var(--color-pink)'
    }
    return layer
  }

  function retire(layer: HTMLElement) {
    gsap.killTweensOf(layer)
    gsap.to(layer, {
      yPercent: -100,
      duration: duration(),
      ease: 'power2.inOut',
      onComplete: () => layer.remove(),
    })
  }

  function show(project: Project) {
    const box = stage.value
    if (!box || current?.dataset.slug === project.slug) return
    const next = layerFor(project)
    box.appendChild(next)
    gsap.fromTo(next, {yPercent: 100}, {yPercent: 0, duration: duration(), ease: 'power2.inOut'})
    if (current) retire(current)
    current = next
  }

  function hide() {
    if (!current) return
    retire(current)
    current = null
  }

  onBeforeUnmount(() => {
    if (current) gsap.killTweensOf(current)
    current = null
  })

  return {show, hide}
}
