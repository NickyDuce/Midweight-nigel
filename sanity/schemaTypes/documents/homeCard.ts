import {defineField, defineType} from 'sanity'

// One content card in the Home grid.
export const homeCard = defineType({
  name: 'homeCard',
  title: 'Home card',
  type: 'document',
  fields: [
    defineField({
      name: 'order',
      title: 'Order',
      type: 'number',
      description: 'Lower numbers appear first.',
      validation: (rule) => rule.required().integer(),
    }),
    defineField({
      name: 'kind',
      title: 'Card type',
      type: 'string',
      options: {
        list: [
          {title: 'About section', value: 'aboutSection'},
          {title: 'Client list', value: 'clientList'},
          {title: 'Practice tags', value: 'tags'},
          {title: 'Text', value: 'text'},
        ],
        layout: 'radio',
      },
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'sectionNumber',
      title: 'About section number',
      type: 'string',
      description: 'Matches a Number in the About page sections, for example 01.',
      hidden: ({document}) => document?.kind !== 'aboutSection',
    }),
    defineField({
      name: 'title',
      title: 'Title',
      type: 'string',
      hidden: ({document}) => document?.kind !== 'text',
    }),
    defineField({
      name: 'body',
      title: 'Body',
      type: 'text',
      rows: 4,
      hidden: ({document}) => document?.kind !== 'text',
    }),
  ],
  orderings: [
    {
      title: 'Order',
      name: 'orderAsc',
      by: [{field: 'order', direction: 'asc'}],
    },
  ],
  preview: {
    select: {kind: 'kind', order: 'order', sectionNumber: 'sectionNumber', title: 'title'},
    prepare({kind, order, sectionNumber, title}) {
      const label = kind === 'aboutSection' ? `About ${sectionNumber ?? ''}` : title || kind
      return {title: `${order ?? '?'}. ${label}`, subtitle: kind}
    },
  },
})
