import type {StructureResolver} from 'sanity/structure'

// Singletons (Site settings and About) are edited as one document each.
export const structure: StructureResolver = (S) =>
  S.list()
    .title('Content')
    .items([
      S.listItem()
        .title('Site settings')
        .id('siteSettings')
        .child(S.document().schemaType('siteSettings').documentId('siteSettings')),
      S.listItem()
        .title('About page')
        .id('about')
        .child(S.document().schemaType('about').documentId('about')),
      S.divider(),
      S.documentTypeListItem('homeCard').title('Home cards'),
      S.documentTypeListItem('project').title('Projects'),
      S.documentTypeListItem('client').title('Clients'),
      S.documentTypeListItem('track').title('Music tracks'),
      S.documentTypeListItem('testimonial').title('Testimonials'),
      S.documentTypeListItem('journalPost').title('Journal'),
    ])
