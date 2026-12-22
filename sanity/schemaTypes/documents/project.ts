import {defineField, defineType} from 'sanity'

const CATEGORIES = ['Motion', 'Website', 'Branding', 'Play', 'Photography']

// One project. Mock content until real projects are supplied.
export const project = defineType({
  name: 'project',
  title: 'Project',
  type: 'document',
  fields: [
    defineField({
      name: 'title',
      title: 'Title',
      type: 'string',
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'slug',
      title: 'Slug',
      type: 'slug',
      options: {source: 'title', maxLength: 96},
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'category',
      title: 'Categories',
      type: 'array',
      of: [{type: 'string'}],
      options: {
        list: CATEGORIES.map((c) => ({title: c, value: c})),
      },
    }),
    defineField({
      name: 'role',
      title: 'Role',
      type: 'string',
    }),
    defineField({
      name: 'projectType',
      title: 'Type',
      type: 'string',
      description: 'For example Brand',
    }),
    defineField({
      name: 'date',
      title: 'Date',
      type: 'string',
      description: 'Year and month, formatted YYYY-MM.',
      validation: (rule) =>
        rule.required().regex(/^\d{4}-(0[1-9]|1[0-2])$/, {
          name: 'YYYY-MM',
          invert: false,
        }),
    }),
    defineField({
      name: 'client',
      title: 'Client',
      type: 'reference',
      to: [{type: 'client'}],
    }),
    defineField({
      name: 'description',
      title: 'Description',
      type: 'text',
      rows: 4,
    }),
    defineField({
      name: 'coverImage',
      title: 'Cover image',
      type: 'imageWithAlt',
    }),
    defineField({
      name: 'videos',
      title: 'Videos',
      type: 'array',
      of: [{type: 'mux.video'}],
      description: 'Optional. Add as many videos as the project needs. Each plays on a loop, muted, with no controls.',
    }),
    defineField({
      name: 'gallery',
      title: 'Gallery',
      type: 'array',
      of: [{type: 'imageWithAlt'}],
    }),
    defineField({
      name: 'layout',
      title: 'Layout',
      type: 'string',
      options: {
        list: [
          {title: 'Column', value: 'column'},
          {title: 'Grid', value: 'grid'},
          {title: 'Sections', value: 'sections'},
        ],
        layout: 'radio',
      },
      initialValue: 'column',
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'sections',
      title: 'Sections',
      type: 'array',
      of: [{type: 'projectSection'}],
      hidden: ({document}) => document?.layout !== 'sections',
    }),
    defineField({
      name: 'visitUrl',
      title: 'Visit link',
      type: 'url',
    }),
    defineField({
      name: 'order',
      title: 'Order',
      type: 'number',
    }),
    defineField({
      name: 'featured',
      title: 'Featured',
      type: 'boolean',
      initialValue: false,
    }),
    defineField({
      name: 'status',
      title: 'Status',
      type: 'string',
      options: {
        list: [
          {title: 'Draft', value: 'draft'},
          {title: 'Published', value: 'published'},
        ],
        layout: 'radio',
      },
      initialValue: 'draft',
      validation: (rule) => rule.required(),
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
    select: {title: 'title', status: 'status', media: 'coverImage'},
    prepare({title, status, media}) {
      return {title: title || 'Untitled project', subtitle: status, media}
    },
  },
})
