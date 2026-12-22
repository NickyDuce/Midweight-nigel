import type {ImageMedia, Project, VideoMedia} from './content'

/*
 * The project page: which media the scroller shows, how each project's block is laid out, and the
 * metadata rows. Plain functions, so they can be checked in Node without a browser.
 */

export type ViewMode = 'current' | 'column'

export type Tile =
  | {kind: 'text'; heading: string; body: string}
  | {kind: 'image'; image: ImageMedia}
  | {kind: 'video'; video: VideoMedia; title: string}
  | {kind: 'placeholder'; ratio: number}

/** One project's media in the scroller. Grid projects use two columns, unless the view is forced to Column. */
export interface Block {
  slug: string
  title: string
  grid: boolean
  tiles: Tile[]
}

export interface MetaRow {
  label: string
  value: string
  /** Set for a row that links out, such as the visit link. */
  href?: string
}

// The grey placeholders from the Figma frame: 597 px wide, 585 px and 627 px tall. CSS aspect-ratio is width / height.
const PLACEHOLDER_RATIOS = [597 / 585, 597 / 627]

/**
 * A project's media in its own order. Gallery or sections come first. The cover is used only when
 * a project has no other media, so the cover is never shown twice. A project with no media at all
 * shows the grey placeholders.
 */
export function tilesOf(project: Project): Tile[] {
  const tiles: Tile[] = []
  if (project.layout === 'sections') {
    for (const section of project.sections) {
      if (section.heading || section.body) tiles.push({kind: 'text', heading: section.heading, body: section.body})
      if (section.image) tiles.push({kind: 'image', image: section.image})
      if (section.video) tiles.push({kind: 'video', video: section.video, title: project.title})
    }
  } else {
    for (const video of project.videos) tiles.push({kind: 'video', video, title: project.title})
    for (const image of project.gallery) tiles.push({kind: 'image', image})
  }
  if (!tiles.length && project.cover) tiles.push({kind: 'image', image: project.cover})
  if (!tiles.length) {
    for (const ratio of PLACEHOLDER_RATIOS) tiles.push({kind: 'placeholder', ratio})
  }
  return tiles
}

export function blockOf(project: Project, view: ViewMode): Block {
  return {
    slug: project.slug,
    title: project.title,
    grid: view === 'current' && project.layout === 'grid',
    tiles: tilesOf(project),
  }
}

/** The projects in scroll order: the one on the page first, then the rest, wrapping round. */
export function loopFrom<T>(items: T[], start: number): T[] {
  return [...items.slice(start), ...items.slice(0, start)]
}

/** The previous and next project, wrapping at either end, so the pager always has a target. */
export function neighbours<T>(items: T[], index: number): {previous: T; next: T} {
  const n = items.length
  const at = (i: number): T => items[((i % n) + n) % n] as T
  return {previous: at(index - 1), next: at(index + 1)}
}

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']

/** Turns a YYYY-MM date into the page label, for example DEC 2026. Any other value passes through. */
export function formatMonth(value: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(value)
  const month = match ? MONTHS[Number(match[2]) - 1] : undefined
  return match && month ? `${month} ${match[1]}` : value
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

/**
 * The completion pill on the open project, for example Completed June. A YYYY-MM date gives the month name, and any
 * other value is shown as it is. An empty date gives an empty label, which leaves the pill out.
 */
export function completedLabel(value: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(value.trim())
  const month = match ? MONTH_NAMES[Number(match[2]) - 1] : undefined
  if (month) return `Completed ${month}`
  return value.trim() ? `Completed ${value.trim()}` : ''
}

/** One of the detail pills on the open project's image. A pill with an href is a link. */
export interface DetailPill {
  text: string
  href?: string
}

/** The metadata table rows. A row with no value is left out. The visit link comes last, when the project has one. */
export function metaRows(project: Project): MetaRow[] {
  const rows: MetaRow[] = [
    {label: 'Title', value: project.title},
    {label: 'Type', value: project.projectType || project.categories.join(' / ')},
    {label: 'Role', value: project.role},
    {label: 'Client', value: project.client},
    {label: 'Date', value: formatMonth(project.date)},
  ]
  if (project.visitUrl) rows.push({label: 'Link', value: 'Visit project', href: project.visitUrl})
  return rows.filter((row) => row.value.trim() !== '')
}
