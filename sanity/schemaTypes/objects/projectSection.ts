import {defineField, defineType} from 'sanity'

// Used by the sections project layout.
export const projectSection = defineType({
  name: 'projectSection',
  title: 'Project section',
  type: 'object',
  fields: [
    defineField({
      name: 'heading',
      title: 'Heading',
      type: 'string',
    }),
    defineField({
      name: 'body',
      title: 'Body',
      type: 'text',
      rows: 4,
    }),
    defineField({
      name: 'image',
      title: 'Image',
      type: 'imageWithAlt',
    }),
    defineField({
      name: 'video',
      title: 'Video',
      type: 'mux.video',
    }),
  ],
  preview: {
    select: {heading: 'heading', media: 'image'},
    prepare({heading, media}) {
      return {title: heading || 'Untitled section', media}
    },
  },
})
