import {computed} from 'vue'
import type {Testimonial} from '../lib/content'

/** The testimonials from Sanity, newest first. With none published, every testimonial block stays hidden. */
export function useTestimonials(source: () => Testimonial[] | undefined) {
  return computed(() => source() ?? [])
}
