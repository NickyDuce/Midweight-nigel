/*
 * The work page's two views: the grid of visuals and the list of projects. The list is a table with a sortable header.
 * Hovering a row shows the project's hero image beside the cursor (WorkList.vue).
 */

export type WorkView = 'grid' | 'list'

export type SortKey = 'name' | 'type' | 'service' | 'year'
export type SortDir = 'asc' | 'desc'

/** The visual a row's preview shows: the project's hero, or its first visual. A project with no media is a grey placeholder. */
export type ListVisual =
  | {kind: 'image'; src: string; srcset: string}
  | {kind: 'video'; playbackId: string}
  | {kind: 'placeholder'}

/** One row of the list: a project, with the four cells the table shows. */
export interface ListRow {
  slug: string
  title: string
  type: string
  service: string
  /** The year shown in the table. */
  year: string
  /** The date as stored (YYYY-MM), so the year column sorts by month too. */
  date: string
  visual: ListVisual
}

/** Sorts the rows by one column. With no key the rows keep the site's project order. */
export function sortRows(rows: ListRow[], key: SortKey | null, dir: SortDir): ListRow[] {
  if (!key) return rows
  const valueOf: Record<SortKey, (row: ListRow) => string> = {
    name: (row) => row.title,
    type: (row) => row.type,
    service: (row) => row.service,
    year: (row) => row.date,
  }
  const read = valueOf[key]
  const sign = dir === 'asc' ? 1 : -1
  return [...rows].sort((a, b) => sign * read(a).localeCompare(read(b), undefined, {numeric: true, sensitivity: 'base'}))
}
