import tailwindcss from '@tailwindcss/vite'
import {fetchSiteData} from './app/lib/sanity'
import {homeProjects} from './app/data/home-projects'

// Sanity project ID and dataset come from .env (see .env.example). The default is the portfolio's project,
// zzvfd8m1. If Sanity can't be reached at build time, the build uses the fallback copy.
const sanityProjectId = process.env.SANITY_PROJECT_ID || 'zzvfd8m1'
const sanityDataset = process.env.SANITY_DATASET || 'production'
// Optional. Leave blank for Sanity's API. Set it only to point the build at a proxy or a local mock.
const sanityApiHost = process.env.SANITY_API_HOST ?? ''

// Optional. Where the contact form POSTs an enquiry as JSON (a form service such as Formspree, or your own function).
// Without it, Send opens the visitor's email app with their answers filled in.
const contactEndpoint = process.env.CONTACT_ENDPOINT ?? ''

// Sets the render mode before first paint: WebGL only on wide, pointer-and-hover screens without reduced motion.
const renderMode = `(function () {
  var q = '(min-width: 1024px) and (pointer: fine) and (hover: hover) and (prefers-reduced-motion: no-preference)';
  document.documentElement.dataset.mode = matchMedia(q).matches ? 'gl' : 'html';
})();`

export default defineNuxtConfig({
  compatibilityDate: '2026-12-15',
  // Static output: `npm run build` (nuxt generate) writes the site once, with Sanity content fetched at build time.
  devServer: {port: 4321},
  css: [
    '~/assets/css/main.css',
    '~/assets/css/home.css',
    '~/assets/css/gooey.css',
    '~/assets/css/music.css',
    '~/assets/css/dock.css',
    '~/assets/css/project.css',
    '~/assets/css/work.css',
    '~/assets/css/project-page.css',
    '~/assets/css/about.css',
    '~/assets/css/contact.css',
    '~/assets/css/journal.css',
    '~/assets/css/mobile.css',
    '~/assets/css/page-arc.css',
  ],
  nitro: {
    hooks: {
      // The work collection at /work, plus one static page per project, so /work/<slug> builds with the rest of the site.
      // Without Sanity the mock projects give the list.
      async 'prerender:routes'(routes: Set<string>) {
        const {projects} = await fetchSiteData(sanityProjectId, sanityDataset, sanityApiHost)
        routes.add('/work')
        routes.add('/about')
        routes.add('/contact')
        routes.add('/journal')
        for (const project of projects.length ? projects : homeProjects) routes.add(`/work/${project.slug}`)
      },
    },
  },
  vite: {
    plugins: [tailwindcss()],
  },
  runtimeConfig: {
    public: {
      sanityProjectId,
      sanityDataset,
      sanityApiHost,
      contactEndpoint,
    },
  },
  vue: {
    compilerOptions: {
      // <mux-player> is a web component that Mux registers when the client loads it.
      isCustomElement: (tag: string) => tag === 'mux-player',
    },
  },
  app: {
    head: {
      htmlAttrs: {lang: 'en'},
      link: [
        // The MWC logo on white, made from public/graphics/MWC Logo.svg: browser tabs, then iPhone and Android home screens.
        {rel: 'icon', href: '/favicon.ico', sizes: '32x32'},
        {rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml'},
        {rel: 'apple-touch-icon', href: '/apple-touch-icon.png'},
        {rel: 'manifest', href: '/site.webmanifest'},
        {rel: 'preload', href: '/fonts/TWKLausanne-400.woff2', as: 'font', type: 'font/woff2', crossorigin: 'anonymous'},
      ],
      script: [{tagPosition: 'head', innerHTML: renderMode}],
    },
  },
})
