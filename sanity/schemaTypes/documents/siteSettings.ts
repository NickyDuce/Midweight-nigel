import {defineField, defineType} from 'sanity'

// Singleton: one document for site-wide content.
export const siteSettings = defineType({
  name: 'siteSettings',
  title: 'Site settings',
  type: 'document',
  fields: [
    defineField({
      name: 'ownerShortName',
      title: 'Header name',
      type: 'string',
      description: 'For example Nigel T.Wasarirevu',
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'ownerFullName',
      title: 'Full name',
      type: 'string',
      description: 'Used in the footer and the About label.',
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'availabilityLabel',
      title: 'Availability label',
      type: 'string',
      description: 'For example Now Available',
    }),
    defineField({
      name: 'availabilityPills',
      title: 'Projects page pills',
      type: 'array',
      of: [{type: 'string'}],
      description: 'Two pills on the Projects page.',
    }),
    defineField({
      name: 'email',
      title: 'Email',
      type: 'string',
      description: 'Placeholder until confirmed.',
      validation: (rule) => rule.email(),
    }),
    defineField({
      name: 'instagramHandle',
      title: 'Instagram handle',
      type: 'string',
      description: 'Placeholder until confirmed.',
    }),
    defineField({
      name: 'linkedinUrl',
      title: 'LinkedIn URL',
      type: 'url',
      description: 'Full profile link, for example https://www.linkedin.com/in/... Empty keeps Linked-In unavailable on the site.',
      validation: (rule) => rule.uri({scheme: ['http', 'https']}),
    }),
    defineField({
      name: 'copyright',
      title: 'Copyright line',
      type: 'string',
    }),
    defineField({
      name: 'navLabels',
      title: 'Navigation labels',
      type: 'array',
      of: [{type: 'string'}],
      initialValue: ['About', 'Work', 'Contact'],
    }),
  ],
  preview: {
    prepare() {
      return {title: 'Site settings'}
    },
  },
})
