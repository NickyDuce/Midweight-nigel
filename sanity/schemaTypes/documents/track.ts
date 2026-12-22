import {defineField, defineType} from 'sanity'

// One song for the site's music player. Tracks play in the order set here, then loop.
export const track = defineType({
  name: 'track',
  title: 'Track',
  type: 'document',
  fields: [
    defineField({
      name: 'title',
      title: 'Title',
      type: 'string',
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'artist',
      title: 'Artist',
      type: 'string',
    }),
    defineField({
      name: 'audio',
      title: 'MP3 file',
      type: 'file',
      description: 'Upload an MP3.',
      options: {accept: 'audio/mpeg,.mp3'},
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'cover',
      title: 'Cover image',
      type: 'image',
      description: 'Optional. Shown square in the player; a grey square shows without one.',
      options: {hotspot: true},
    }),
    defineField({
      name: 'order',
      title: 'Play order',
      type: 'number',
      description: 'Lower numbers play first.',
    }),
  ],
  orderings: [
    {title: 'Play order', name: 'playOrder', by: [{field: 'order', direction: 'asc'}]},
  ],
  preview: {
    select: {title: 'title', subtitle: 'artist', media: 'cover'},
  },
})
