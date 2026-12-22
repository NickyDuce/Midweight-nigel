import {defineField, defineType} from 'sanity'

// Singleton: the About page, plus the personal media column.
export const about = defineType({
  name: 'about',
  title: 'About page',
  type: 'document',
  fields: [
    defineField({
      name: 'heading',
      title: 'Heading',
      type: 'string',
      description: 'Shown above the About cards. Default: Midweight Creative.',
    }),
    defineField({
      name: 'intro',
      title: 'Intro',
      type: 'text',
      rows: 4,
      description: 'The About callout from Notion.',
    }),
    defineField({
      name: 'homeIntro',
      title: 'Home intro',
      type: 'string',
      description: 'Shown in the Home intro card. Confirm the wording.',
    }),
    defineField({
      name: 'sections',
      title: 'Sections',
      type: 'array',
      of: [{type: 'aboutSection'}],
    }),
    defineField({
      name: 'practiceTags',
      title: 'Practice tags',
      type: 'array',
      of: [{type: 'string'}],
    }),
    defineField({
      name: 'aboutMedia',
      title: 'About media column',
      type: 'array',
      of: [{type: 'aboutMedia'}],
      description: 'Personal video and stills for the About page. Not projects.',
    }),
  ],
  preview: {
    prepare() {
      return {title: 'About page'}
    },
  },
})
