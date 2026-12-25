import {defineField, defineType} from 'sanity'

// The Journal: its own collection, apart from the projects. The hero image shows on the grid; the pop-up shows it
// first in a carousel, followed by the media in the order given here.
export const journalPost = defineType({
  name: 'journalPost',
  title: 'Journal',
  type: 'document',
  fields: [
    defineField({
      name: 'title',
      title: 'Title',
      type: 'string',
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'description',
      title: 'Short description',
      type: 'text',
      rows: 3,
      validation: (rule) => rule.max(240),
    }),
    defineField({
      name: 'heroImage',
      title: 'Hero image',
      type: 'imageWithAlt',
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'media',
      title: 'Images and video',
      type: 'array',
      of: [{type: 'imageWithAlt'}, {type: 'mux.video', title: 'Video'}],
      description: 'Add any mix of images and videos. Drag to reorder.',
    }),
    defineField({
      name: 'date',
      title: 'Date',
      type: 'date',
      description: 'Newest posts come first.',
      initialValue: () => new Date().toISOString().slice(0, 10),
    }),
  ],
  preview: {
    select: {title: 'title', subtitle: 'date', media: 'heroImage'},
  },
})
