import {defineField, defineType} from 'sanity'

export const aboutSection = defineType({
  name: 'aboutSection',
  title: 'About section',
  type: 'object',
  fields: [
    defineField({
      name: 'number',
      title: 'Number',
      type: 'string',
      description: 'For example 01. Home cards refer to sections by this number.',
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'heading',
      title: 'Heading',
      type: 'string',
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'paragraphs',
      title: 'Paragraphs',
      type: 'array',
      of: [{type: 'text', rows: 4}],
      validation: (rule) => rule.required().min(1),
    }),
    defineField({
      name: 'isLead',
      title: 'Lead section',
      type: 'boolean',
      description: 'Set when this section opens with the larger lead paragraph. Confirm against the design.',
      initialValue: false,
    }),
  ],
  preview: {
    select: {number: 'number', heading: 'heading'},
    prepare({number, heading}) {
      return {title: `${number ?? ''} ${heading ?? ''}`.trim()}
    },
  },
})
