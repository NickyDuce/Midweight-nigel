// Fallback copy from the "Nigel T.W Microsite" Notion page, used until Sanity content exists.
// Client names are placeholders.
export const fallback = {
  settings: {
    ownerShortName: 'Nigel T.Wasarirevu',
    ownerFullName: 'Nigel Tanatswa Wasarirevu',
    availabilityLabel: 'Now Available',
    email: 'nigel@nofinishline.studio',
    instagramHandle: '@social',
    linkedinUrl: '',
    copyright: '© 2026 Nigel Tanatswa Wasarirevu All Rights Reserved.',
    navLabels: ['About', 'Work', 'Contact'],
  },
  about: {
    intro:
      "I'm Nigel T.W, a Melbourne-based designer and creative developer working across brand, strategy and the web. I bring ideas from early thinking through to considered digital experiences, with an eye for typography, movement and the details that make a difference.",
    homeIntro: 'Working with ambitious founders at pivotal moments for execution',
    sections: [
      {
        number: '01',
        heading: 'Who I work with',
        paragraphs: [
          'I work with ambitious people, businesses and creative teams who care about how their ideas are expressed. Whether shaping a brand or building for the web, I bring a thoughtful, hands-on approach to projects that need both a clear direction and careful execution.',
          "As an independent creative and founder of No Finish Line, I'm comfortable taking initiative, collaborating with others and carrying an idea through from concept to delivery.",
        ],
      },
      {
        number: '02',
        heading: 'My approach',
        paragraphs: [
          "Good work starts with understanding: what needs to be said, who it's for and what it should make possible. My background in business and marketing helps me look beyond the surface, connecting creative decisions to the people and purpose behind a project.",
          "From there, I explore, test and refine. An early idea might become a visual identity, an interaction or a complete digital experience. I'm interested in work that feels distinctive without losing its clarity, and in the small details that make it feel considered, useful and alive.",
        ],
      },
      {
        number: '03',
        heading: 'What I bring',
        paragraphs: [
          'I move between thinking and making, bringing strategic perspective to visual decisions and technical understanding to the design process. I enjoy working independently and alongside a team, contributing ideas openly and following them through with care.',
        ],
      },
      {
        number: '04',
        heading: 'Projects for Play',
        paragraphs: [
          'Projects for Play is a space for self-initiated work, experimentation and the occasional detour. These seasonal projects give me room to follow an idea, explore unfamiliar techniques and make things without a prescribed outcome.',
          'They keep my practice curious and often bring a fresh perspective back to the work I do with others.',
        ],
      },
    ],
    practiceTags: [
      'Digital Design',
      'Visual Identity',
      'Art Direction',
      'Website Applications',
      'Headless CMS',
      'E-commerce',
      'Front-end Development',
    ],
  },
  // The About page copy from the design, used until Sanity has it. The first card holds the video, so it has no paragraphs.
  aboutPage: {
    heading: 'Midweight Creative',
    sections: [
      {number: '01', heading: 'Away From Home', paragraphs: []},
      {
        number: '02',
        heading: 'Creative Stance',
        paragraphs: [
          'Good work starts with understanding: Content + Audience, then looking beyond the surface, connecting creative decisions to the people and purpose behind a project.',
        ],
      },
      {
        number: '03',
        heading: 'What I bring',
        paragraphs: [
          'I move between thinking and making, bringing strategic perspective to visual decisions and technical understanding to the design process.',
        ],
      },
    ],
  },
  clients: [{name: 'Client A'}, {name: 'Client B'}, {name: 'Client C'}],
  // Contact page copy that is not in Sanity yet. The testimonial is a placeholder until a real quote is supplied.
  contact: {
    providing: ['Website', 'Branding', 'Motion'],
    testimonial: {
      quote: '[Client quote — anonymous founder testimonial to be supplied before launch.]',
      name: 'Name',
    },
  },
}
