import {defineField, defineType} from 'sanity'

// Feeds the Past clients card on the Home page.
export const client = defineType({
  name: 'client',
  title: 'Client',
  type: 'document',
  fields: [
    defineField({
      name: 'name',
      title: 'Name',
      type: 'string',
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'url',
      title: 'Website',
      type: 'url',
    }),
    defineField({
      name: 'logo',
      title: 'Logo',
      type: 'imageWithAlt',
      description: 'Optional. Decide whether the card shows names or logos.',
    }),
  ],
  preview: {
    select: {title: 'name', media: 'logo'},
  },
})
