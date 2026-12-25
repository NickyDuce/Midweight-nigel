import {siteSettings} from './documents/siteSettings'
import {about} from './documents/about'
import {homeCard} from './documents/homeCard'
import {project} from './documents/project'
import {client} from './documents/client'
import {track} from './documents/track'
import {testimonial} from './documents/testimonial'
import {journalPost} from './documents/journalPost'
import {imageWithAlt} from './objects/imageWithAlt'
import {aboutSection} from './objects/aboutSection'
import {aboutMedia} from './objects/aboutMedia'
import {projectSection} from './objects/projectSection'

export const schemaTypes = [
  // Documents
  siteSettings,
  about,
  homeCard,
  project,
  client,
  track,
  testimonial,
  journalPost,
  // Reusable objects
  imageWithAlt,
  aboutSection,
  aboutMedia,
  projectSection,
]
