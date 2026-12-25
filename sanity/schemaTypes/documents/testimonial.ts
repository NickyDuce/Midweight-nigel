import {defineField, defineType} from 'sanity'

// Client testimonials. They loop on the Contact page (desktop) and the phone home page. One linked to a project
// also shows beside that project's details.
export const testimonial = defineType({
  name: 'testimonial',
  title: 'Testimonial',
  type: 'document',
  fields: [
    defineField({
      name: 'quote',
      title: 'Quote',
      type: 'text',
      rows: 3,
      description: 'The client’s own words, without quote marks. Keep it short: two lines read best.',
      validation: (rule) => rule.required().max(160),
    }),
    defineField({
      name: 'name',
      title: 'Client name',
      type: 'string',
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'date',
      title: 'Date added',
      type: 'date',
      initialValue: () => new Date().toISOString().slice(0, 10),
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'project',
      title: 'Project',
      type: 'reference',
      to: [{type: 'project'}],
      description: 'Optional. Shows this quote on that project’s page.',
    }),
  ],
  preview: {
    select: {title: 'name', subtitle: 'quote'},
  },
})
