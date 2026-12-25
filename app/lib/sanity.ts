import {createClient} from '@sanity/client'
import {
  buildSlides,
  createImageBuilder,
  toAboutMedia,
  toAboutSection,
  toCard,
  toJournalPost,
  toTestimonial,
  toProject,
  toTrack,
  type AboutMedia,
  type AboutSection,
  type HomeCard,
  type JournalPost,
  type Testimonial,
  type Project,
  type Slide,
  type Track,
} from './content'

export type SiteData = {
  settings: Record<string, any> | null
  about: Record<string, any> | null
  media: AboutMedia[]
  aboutSections: AboutSection[]
  clients: Array<Record<string, any>>
  projects: Project[]
  cards: HomeCard[]
  slides: Slide[]
  tracks: Track[]
  testimonials: Testimonial[]
  journal: JournalPost[]
}

const empty: SiteData = {settings: null, about: null, media: [], aboutSections: [], clients: [], projects: [], cards: [], slides: [], tracks: [], testimonials: [], journal: []}

// Mux video fields: the playback ID, policy and status of the Mux asset a video points to.
const videoItem = `{"playbackId": asset->playbackId, "policy": asset->data.playback_ids[0].policy, "status": asset->status}`
const videoField = `video${videoItem}`

// Images keep their asset reference (no ->), so the image builder can apply the hotspot and crop.
// A project holds any number of videos, in the order they were added in Sanity.
export const PROJECTS_QUERY = `*[_type == "project" && status == "published"] | order(order asc, date desc){
  _id, title, "slug": slug.current, category, role, projectType, date, description, layout, visitUrl, order,
  techStack, rolesIntro, roles, headline, location,
  "client": client->name,
  coverImage{..., alt, caption},
  "heroVideo": heroVideo${videoItem},
  "videos": videos[]${videoItem},
  gallery[]{..., alt, caption},
  sections[]{heading, body, image{..., alt, caption}, ${videoField}}
}`

// The About document, with its media column. Stills keep their asset reference for the image builder.
export const ABOUT_QUERY = `*[_type == "about"][0]{
  heading, intro, homeIntro, sections[]{ number, heading, paragraphs, isLead }, practiceTags,
  aboutMedia[]{ kind, caption, still{..., alt, caption}, ${videoField} }
}`

export const CARDS_QUERY = `*[_type == "homeCard"] | order(order asc){ _id, order, kind, sectionNumber, title, body }`

// Music player tracks in play order. A track with no MP3 is left out. The URL is the file's public address.
export const TRACKS_QUERY = `*[_type == "track" && defined(audio.asset)] | order(order asc, _createdAt asc){
  _id, title, artist, "audioUrl": audio.asset->url, cover{..., alt}
}`

// Client testimonials, newest first.
export const TESTIMONIALS_QUERY = `*[_type == "testimonial" && defined(quote)] | order(date desc){
  _id, quote, name, date, "projectSlug": project->slug.current
}`

// Journal posts, newest first.
export const JOURNAL_QUERY = `*[_type == "journalPost" && defined(heroImage.asset)] | order(date desc){
  _id, title, description, date,
  heroImage{..., alt, caption},
  media[]{..., "playbackId": asset->playbackId, "policy": asset->data.playback_ids[0].policy, "ratio": asset->data.aspect_ratio}
}`

/**
 * Loads site content from Sanity. Without a project ID it returns empty content, so the page
 * builds with the fallback copy and works before Sanity is set up.
 *
 * apiHost is optional. It points the client at a Sanity proxy, or at a local mock in tests.
 */
export async function fetchSiteData(projectId: string, dataset: string, apiHost = ''): Promise<SiteData> {
  if (!projectId) return empty

  const client = createClient({
    projectId,
    dataset,
    apiVersion: '2026-12-01',
    useCdn: apiHost ? false : true,
    ...(apiHost ? {apiHost} : {}),
  })

  try {
    const [settings, about, clients, projects, cards, tracks, testimonials, journal] = await Promise.all([
      client.fetch(`*[_type == "siteSettings"][0]`),
      client.fetch(ABOUT_QUERY),
      client.fetch(`*[_type == "client"] | order(name asc){ name, url }`),
      client.fetch(PROJECTS_QUERY),
      client.fetch(CARDS_QUERY),
      client.fetch(TRACKS_QUERY),
      client.fetch(TESTIMONIALS_QUERY),
      client.fetch(JOURNAL_QUERY),
    ])

    const builder = createImageBuilder(projectId, dataset)
    const mappedProjects = (projects as Array<Record<string, any>>).map((p) => toProject(p, builder))
    const mappedCards = (cards as Array<Record<string, any>>).map((c) => toCard(c, about, clients))
    const mappedMedia = ((about?.aboutMedia ?? []) as Array<Record<string, any>>)
      .map((m) => toAboutMedia(m, builder))
      .filter((m): m is AboutMedia => m !== null)
    const mappedAboutSections = ((about?.sections ?? []) as Array<Record<string, any>>).map((s) => toAboutSection(s))
    return {
      settings,
      about,
      media: mappedMedia,
      aboutSections: mappedAboutSections,
      clients,
      projects: mappedProjects,
      cards: mappedCards,
      slides: buildSlides(mappedCards, mappedProjects),
      tracks: (tracks as Array<Record<string, any>>)
        .map((t) => toTrack(t, builder))
        .filter((t): t is Track => t !== null),
      testimonials: (testimonials as Array<Record<string, any>>).map(toTestimonial).filter((t): t is Testimonial => t !== null),
      journal: (journal as Array<Record<string, any>>)
        .map((post) => toJournalPost(post, builder))
        .filter((post): post is JournalPost => post !== null),
    }
  } catch (error) {
    console.warn('Sanity fetch failed, using fallback content.', error)
    return empty
  }
}
