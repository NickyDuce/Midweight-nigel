import type {Project} from '../lib/content'

export type Category = 'Motion' | 'Website' | 'Branding' | 'Play' | 'Photography'

/** Tag colours from the Figma home frame. Photography has no tag colour in Figma yet, so it uses the brand grey. */
const tones: Record<Category, string> = {
  Motion: '#b1ff9c',
  Website: '#ffe69c',
  Branding: '#fdc4d0',
  Play: '#ff2427',
  Photography: '#f3f3f3',
}

export function toneFor(category: Category): string {
  return tones[category]
}

const MOCK_SYNOPSIS = 'Mock synopsis. Replace with the project summary once the copy is ready.'
// The placeholder copy of the project page's Figma frame.
const MOCK_TECH =
  'An early idea might become a visual identity, an interaction or a complete digital experience. I’m interested in work that feels distinctive without losing its clarity—and in the small details that make it feel considered, useful and alive.'
const MOCK_ROLES_INTRO =
  'This project required me to play multiple roles, but with a helpful team we managed to build something elegant. My responsibilities on this project involved:'

function mock(index: number, title: string, category: Category): Project {
  return {
    id: `mock-${index}`,
    slug: `project-${index}`,
    role: '',
    projectType: '',
    title,
    categories: [category],
    date: '2026-12',
    synopsis: MOCK_SYNOPSIS,
    cover: null,
    heroVideo: null,
    videos: [],
    gallery: [],
    layout: 'column',
    sections: [],
    visitUrl: '',
    client: '',
    order: null,
    techStack: MOCK_TECH,
    rolesIntro: MOCK_ROLES_INTRO,
    roles: ['Developer', 'Website', 'Director'],
    headline: '',
    location: 'Melb',
  }
}

/**
 * Fallback tiles for when Sanity is not set up. Titles follow the Figma frame. The media is empty,
 * so an open tile shows the grey placeholders from the design.
 */
export const homeProjects: Project[] = [
  mock(0, 'Title — Photography For X', 'Motion'),
  mock(1, 'Title Of Project', 'Website'),
  mock(2, 'Title Of Project', 'Branding'),
  mock(3, 'Project Title', 'Play'),
  mock(4, 'Title Of Project', 'Motion'),
  mock(5, 'Title Of Project', 'Branding'),
  mock(6, 'Title Of Project', 'Website'),
]

/** The projects for the work collection and the Work drop-down: the Sanity list when it has projects, otherwise the mocks. */
export function menuProjects(cmsProjects?: Project[] | null): Project[] {
  return cmsProjects?.length ? cmsProjects : homeProjects
}
