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
      name: 'heroVideo',
      title: 'Hero video',
      type: 'mux.video',
      description: 'Project page: the video on the right of the pair under the detail cards. When empty, the first of Videos is used.',
    }),
    defineField({
      name: 'videos',
      title: 'Videos',
      type: 'array',
      of: [{type: 'mux.video'}],
      description: 'Optional. Add as many videos as the project needs. Each plays on a loop, muted, with no controls. On the project page they rotate on the left, beside the hero video.',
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
      name: 'techStack',
      title: 'Tech stack',
      type: 'text',
      rows: 4,
      description: 'Project page: the text in the Tech Stack card. The card is left out when this is empty.',
    }),
    defineField({
      name: 'rolesIntro',
      title: 'Roles introduction',
      type: 'text',
      rows: 3,
      description: 'Project page: the text in the Project Roles card.',
    }),
    defineField({
      name: 'roles',
      title: 'Roles',
      type: 'array',
      of: [{type: 'string'}],
      description: 'Project page: the labels in the Project Roles card, for example Developer. When empty, Role is used.',
    }),
    defineField({
      name: 'headline',
      title: 'Headline',
      type: 'string',
      description: 'Project page: the line above the detail cards. When empty: Work that functions with elegance.',
    }),
    defineField({
      name: 'location',
      title: 'Location',
      type: 'string',
      description: 'Shown with the year under the project title, for example Melb.',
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
