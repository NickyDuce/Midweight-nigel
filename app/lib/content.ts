import {createImageUrlBuilder} from '@sanity/image-url'

/*
 * Content model for the home track, and the mapping from Sanity documents to it.
 * Everything here is plain data in and plain data out, so it can be tested without a browser.
 */

export type Layout = 'column' | 'grid' | 'sections'

export interface ImageMedia {
  src: string
  srcset: string
  width: number
  height: number
  alt: string
  caption: string
}

/** A Mux video with public playback. Signed playback needs a server, so it is skipped. */
export interface VideoMedia {
  playbackId: string
}

/** One item in the About page media column: a still or a public Mux video, with its caption. */
export interface AboutMedia {
  image: ImageMedia | null
  video: VideoMedia | null
  caption: string
}

/** One About accordion item: its number, heading and paragraphs. */
export interface AboutSection {
  number: string
  heading: string
  paragraphs: string[]
}

/** Maps an About accordion section. Paragraphs are kept in order; an empty one is skipped. */
export function toAboutSection(raw: Record<string, any>): AboutSection {
  return {
    number: String(raw.number ?? ''),
    heading: String(raw.heading ?? ''),
    paragraphs: (raw.paragraphs ?? []).map((p: unknown) => String(p)).filter((p: string) => p.length > 0),
  }
}

export interface ProjectSection {
  heading: string
  body: string
  image: ImageMedia | null
  video: VideoMedia | null
}

export interface Project {
  id: string
  slug: string
  title: string
  role: string
  projectType: string
  categories: string[]
  date: string
  synopsis: string
  cover: ImageMedia | null
  heroVideo: VideoMedia | null
  videos: VideoMedia[]
  gallery: ImageMedia[]
  layout: Layout
  sections: ProjectSection[]
  visitUrl: string
  client: string
  order: number | null
  /** The project page's detail cards, its headline and the place shown under its title. Each may be empty. */
  techStack: string
  rolesIntro: string
  roles: string[]
  headline: string
  location: string
}

/** A song for the music player. The audio is a public MP3 URL; the cover is optional. */
export interface Track {
  id: string
  title: string
  artist: string
  audioUrl: string
  cover: ImageMedia | null
}

/** Maps a track from the Tracks list. Tracks without a file are dropped, since there is nothing to play. */
export function toTrack(raw: Record<string, any>, builder: ImageBuilder | null): Track | null {
  if (!raw?.audioUrl) return null
  return {
    id: String(raw._id),
    title: String(raw.title ?? 'Untitled track'),
    artist: String(raw.artist ?? ''),
    audioUrl: String(raw.audioUrl),
    cover: toImage(raw.cover, builder),
  }
}

export type CardKind = 'aboutSection' | 'clientList' | 'tags' | 'text'

/** A text card from the Home cards list. Its kicker is the label, and its body is the copy. */
export interface HomeCard {
  id: string
  order: number
  kind: CardKind
  kicker: string
  body: string
}

export type Slide =
  | {type: 'project'; key: string; project: Project}
  | {type: 'card'; key: string; card: HomeCard}

/**
 * Widths offered to the browser for each image. The browser picks the smallest one that covers its slot at the
 * screen's pixel density, so the larger entries let a 2x or 3x screen use the full-resolution upload.
 */
export const IMAGE_WIDTHS = [400, 800, 1200, 1600, 2000, 2400] as const

export interface ImageBuilder {
  url(source: Record<string, any>, width: number): string
}

export function createImageBuilder(projectId: string, dataset: string): ImageBuilder {
  const builder = createImageUrlBuilder({projectId, dataset})
  return {
    url(source, width) {
      return builder.image(source).width(width).fit('max').auto('format').url()
    },
  }
}

/** Reads the pixel size from an image asset reference, for example image-abc123-1200x800-jpg. */
export function dimensionsFrom(ref: string | undefined): {width: number; height: number} {
  const match = /-(\d+)x(\d+)-/.exec(ref ?? '')
  return match ? {width: Number(match[1]), height: Number(match[2])} : {width: 4, height: 5}
}

export function toImage(raw: Record<string, any> | null | undefined, builder: ImageBuilder | null): ImageMedia | null {
  if (!raw?.asset?._ref || !builder) return null
  const {width, height} = dimensionsFrom(raw.asset._ref)
  const srcset = IMAGE_WIDTHS.map((w) => `${builder.url(raw, w)} ${w}w`).join(', ')
  return {
    src: builder.url(raw, 800),
    srcset,
    width,
    height,
    alt: String(raw.alt ?? ''),
    caption: String(raw.caption ?? ''),
  }
}

/** Keeps a video only when it has a public playback ID. */
export function toVideo(raw: Record<string, any> | null | undefined): VideoMedia | null {
  if (!raw?.playbackId) return null
  if (raw.policy && raw.policy !== 'public') {
    console.warn(`Mux video ${raw.playbackId} uses ${raw.policy} playback. Only public playback is shown.`)
    return null
  }
  return {playbackId: raw.playbackId}
}

/** Maps an About media item. A video is kept only when it plays publicly; an item with neither is skipped. */
export function toAboutMedia(raw: Record<string, any>, builder: ImageBuilder | null): AboutMedia | null {
  const video = raw.kind === 'video' ? toVideo(raw.video) : null
  const image = video ? null : toImage(raw.still, builder)
  if (!video && !image) return null
  return {image, video, caption: String(raw.caption ?? '')}
}

const LAYOUTS: Layout[] = ['column', 'grid', 'sections']

export function toProject(raw: Record<string, any>, builder: ImageBuilder | null): Project {
  const layout = LAYOUTS.includes(raw.layout) ? raw.layout : 'column'
  return {
    id: String(raw._id ?? raw.slug ?? raw.title),
    slug: String(raw.slug ?? ''),
    title: String(raw.title ?? 'Untitled project'),
    role: String(raw.role ?? ''),
    projectType: String(raw.projectType ?? ''),
    categories: Array.isArray(raw.category) ? raw.category.map(String) : [],
    date: String(raw.date ?? ''),
    synopsis: String(raw.description ?? ''),
    cover: toImage(raw.coverImage, builder),
    heroVideo: toVideo(raw.heroVideo),
    videos: (raw.videos ?? []).map((v: Record<string, any>) => toVideo(v)).filter((v: VideoMedia | null): v is VideoMedia => v !== null),
    gallery: (raw.gallery ?? []).map((g: Record<string, any>) => toImage(g, builder)).filter(Boolean) as ImageMedia[],
    layout,
    sections: (raw.sections ?? []).map((s: Record<string, any>) => ({
      heading: String(s.heading ?? ''),
      body: String(s.body ?? ''),
      image: toImage(s.image, builder),
      video: toVideo(s.video),
    })),
    visitUrl: String(raw.visitUrl ?? ''),
    client: String(raw.client ?? ''),
    order: typeof raw.order === 'number' ? raw.order : null,
    techStack: String(raw.techStack ?? ''),
    rolesIntro: String(raw.rolesIntro ?? ''),
    roles: Array.isArray(raw.roles) ? raw.roles.map(String).filter((role: string) => role.trim() !== '') : [],
    headline: String(raw.headline ?? ''),
    location: String(raw.location ?? ''),
  }
}

/** Turns a Home card into the label and copy the tile shows. The About and client data come from the same fetch. */
export function toCard(
  raw: Record<string, any>,
  about: Record<string, any> | null,
  clients: Array<Record<string, any>>,
): HomeCard {
  const base = {id: String(raw._id), order: Number(raw.order ?? 0), kind: raw.kind as CardKind}
  if (raw.kind === 'aboutSection') {
    const section = (about?.sections ?? []).find((s: Record<string, any>) => s.number === raw.sectionNumber)
    return {
      ...base,
      kicker: section ? `${section.number} ${section.heading}` : String(raw.sectionNumber ?? ''),
      body: section ? String((section.paragraphs ?? [])[0] ?? '') : '',
    }
  }
  if (raw.kind === 'clientList') {
    return {...base, kicker: 'Clients', body: clients.map((c) => c.name).filter(Boolean).join(' · ')}
  }
  if (raw.kind === 'tags') {
    return {...base, kicker: 'Practice', body: (about?.practiceTags ?? []).join(' · ')}
  }
  return {...base, kicker: String(raw.title ?? ''), body: String(raw.body ?? '')}
}

/**
 * Merges home cards and projects into one track order. Lower order comes first. A card wins a tie,
 * and projects without an order keep the order Sanity returns them in, after the ordered ones.
 */
export function buildSlides(cards: HomeCard[], projects: Project[]): Slide[] {
  const rows: Array<{order: number; slide: Slide}> = [
    ...cards.map((card) => ({order: card.order, slide: {type: 'card' as const, key: card.id, card}})),
    ...projects.map((project, i) => ({
      order: project.order ?? Number.MAX_SAFE_INTEGER - (projects.length - i),
      slide: {type: 'project' as const, key: project.id, project},
    })),
  ]
  rows.sort((a, b) => {
    if (a.order !== b.order) return a.order - b.order
    if (a.slide.type === b.slide.type) return 0
    return a.slide.type === 'card' ? -1 : 1
  })
  return rows.map((row) => row.slide)
}

/** A client's testimonial. projectSlug is set when the quote belongs to one project. */
export interface Testimonial {
  id: string
  quote: string
  name: string
  date: string
  projectSlug: string
}

/** One thing in a Journal post's carousel: an image, or a public Mux video with its width over height. */
export type JournalVisual = {kind: 'image'; image: ImageMedia} | {kind: 'video'; playbackId: string; aspect: number}

/** A post in the Journal collection: the hero image on the grid, and the images and videos that follow it. */
export interface JournalPost {
  id: string
  title: string
  description: string
  date: string
  hero: ImageMedia
  media: JournalVisual[]
}

export function toTestimonial(raw: Record<string, any>): Testimonial | null {
  const quote = String(raw.quote ?? '').trim()
  if (!quote) return null
  return {
    id: String(raw._id),
    quote,
    name: String(raw.name ?? '').trim(),
    date: String(raw.date ?? ''),
    projectSlug: String(raw.projectSlug ?? ''),
  }
}

/** Mux writes a video's shape as text, for example 16:9. */
function aspectOf(ratio: unknown): number {
  const [w, h] = String(ratio ?? '').split(':').map(Number)
  return w && h ? w / h : 16 / 9
}

/** A post with no hero image is left out, as the grid has nothing to show for it. */
export function toJournalPost(raw: Record<string, any>, builder: ImageBuilder | null): JournalPost | null {
  const hero = toImage(raw.heroImage, builder)
  if (!hero) return null
  const media = ((raw.media ?? []) as Array<Record<string, any>>).flatMap((item): JournalVisual[] => {
    if (item?._type === 'mux.video') {
      const video = toVideo(item)
      return video ? [{kind: 'video', playbackId: video.playbackId, aspect: aspectOf(item.ratio)}] : []
    }
    const image = toImage(item, builder)
    return image ? [{kind: 'image', image}] : []
  })
  return {
    id: String(raw._id),
    title: String(raw.title ?? ''),
    description: String(raw.description ?? ''),
    date: String(raw.date ?? ''),
    hero,
    media,
  }
}

/** A date from Sanity (YYYY-MM-DD) as the month and year, for example Dec 2026. Read from the text, so no time zone moves it. */
export function monthYear(date: string): string {
  const match = /^(\d{4})-(\d{2})/.exec(date)
  if (!match) return ''
  const month = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(match[2]) - 1]
  return month ? `${month} ${match[1]}` : ''
}
