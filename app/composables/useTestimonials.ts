import {computed} from 'vue'
import type {Testimonial} from '../lib/content'

// The design's placeholder quotes. They show only while developing (npm run dev), so the layout can be seen before any
// testimonial exists in Sanity. A built site never shows a quote that no client gave.
const PLACEHOLDERS: Testimonial[] = [
  {id: 'sample-1', quote: 'Hope he designs as good as he brews coffee', name: 'Client name', date: '2026-12-01', projectSlug: ''},
  {id: 'sample-2', quote: 'I’m happy he designs better than as he plays card', name: 'Client', date: '2026-11-01', projectSlug: ''},
]

/** The testimonials from Sanity, newest first. */
export function useTestimonials(source: () => Testimonial[] | undefined) {
  return computed(() => {
    const found = source() ?? []
    if (found.length) return found
    return import.meta.dev ? PLACEHOLDERS : []
  })
}
