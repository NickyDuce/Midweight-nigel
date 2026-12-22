import {defineField, defineType} from 'sanity'

// The visual column on the About page: personal video and stills, not projects.
export const aboutMedia = defineType({
  name: 'aboutMedia',
  title: 'About media',
  type: 'object',
  description: 'Personal video or still for the About page. Not a project.',
  fields: [
    defineField({
      name: 'kind',
      title: 'Type',
      type: 'string',
      options: {
        list: [
          {title: 'Video (Mux)', value: 'video'},
          {title: 'Still', value: 'still'},
        ],
        layout: 'radio',
      },
      initialValue: 'still',
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'still',
      title: 'Still',
      type: 'imageWithAlt',
      hidden: ({parent}) => parent?.kind !== 'still',
    }),
    defineField({
      name: 'video',
      title: 'Video',
      type: 'mux.video',
      hidden: ({parent}) => parent?.kind !== 'video',
    }),
    defineField({
      name: 'caption',
      title: 'Caption',
      type: 'string',
    }),
  ],
  preview: {
    select: {kind: 'kind', caption: 'caption', media: 'still'},
    prepare({kind, caption, media}) {
      return {
        title: caption || `${kind ?? 'Media'} item`,
        subtitle: kind,
        media,
      }
    },
  },
})
