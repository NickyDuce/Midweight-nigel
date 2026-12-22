# Nigel T.W portfolio site

Nuxt front end for the one-page home. The Sanity studio is in `sanity/`.

## Run it on your Mac

1. In this folder, run `npm install` once. It reads `package-lock.json`, so you get the same versions I tested.
2. Copy `.env.example` to `.env` and fill in `SANITY_PROJECT_ID`. Leave it blank to use the fallback copy from the Notion page.
3. Run `npm run dev`. The site opens at http://localhost:4321.
4. Run `npm run build` to write the static site to `.output/public`.

## Stack

- Nuxt 4 with Vue 3, static output, and Tailwind CSS v4 through `@tailwindcss/vite`.
- Sanity client for content, with the Notion copy as fallback (`app/data/fallback.ts`). Content is fetched at build time, see Content below.
- `@sanity/image-url` for cover and gallery images, so the studio's crops and hotspots apply. `@mux/mux-player` plays video, and loads only when a project with video is opened.
- Lenis smooth scroll and a GSAP entrance animation (`app/scripts/site.ts`). Both are skipped when reduced motion is on.
- Home track (`app/scripts/track.ts`): free horizontal scroll with wheel, drag, keys and arrow buttons. It switches off below 900 px.
- Three.js media layer (`app/scripts/webgl/`, started from `app/scripts/scene.ts`). Each `[data-webgl-media]` element gets a plane placed exactly over it. Planes bend with scroll speed, drift inside their frame for parallax, and free their image when they leave the viewport. Add `data-webgl-src` with a Sanity image URL to show an image. Without it, the plane shows its flat fill. It runs only on wide screens with a pointer and hover, and without reduced motion.

## Layout

- `app/pages/index.vue`: the home page. Mounts the motion once the page is ready.
- `app/components/HomeSlide.vue`: one tile of the track, or a text card.
- `app/components/ProjectMedia.vue`: the media inside an open project tile.
- `app/scripts/`: plain TypeScript for the motion and WebGL. Keep state logic here, so it can move between frameworks.
- `app/assets/css/`: Tailwind theme and the home page styles.

## Content

- Projects come from Sanity when they are published (status is Published). Drafts are not shown. Projects are ordered by their Order field.
- Home cards and projects share one track order. Lower Order comes first, and a card wins a tie. Projects with no Order go last, in the order Sanity returns them.
- Without Sanity content, the track shows the intro card and the mock projects in `app/data/home-projects.ts`, so the site still builds before Sanity is set up.
- A project tile shows its cover. Opening it shows the project video first, then the gallery (Column or Grid layout), or the sections (Sections layout). The visit link appears when the project has a Visit link.
- Mux videos must use public playback. A signed video is skipped, and the build warns about it, because signed playback needs a server to sign tokens.
- Covers and gallery images are plain `<img>` elements. The WebGL canvas belongs to the first card only, so it can't draw planes over the other tiles yet.
- Project pages live at `/work/<slug>`, one static page per published project (the slug comes from Sanity). The build adds them through the Nitro `prerender:routes` hook in `nuxt.config.ts`.
- The project page shows the project's title, synopsis, and metadata (Type, Role, Client, Date). Empty fields are left out. The right column is a vertical scroller: the project's media first, then the other projects in order, wrapping round. Current Layout keeps each project's own layout (grid projects use two columns); Column stacks everything in one column. Section headings and text are shown in the scroller.
- Queries and fetch: `app/lib/sanity.ts`. Types and mapping, with no network calls: `app/lib/content.ts`. Scroller and page logic: `app/lib/project-page.ts` and `app/components/ProjectScroller.vue`.
- `SANITY_API_HOST` is optional. Leave it blank to use Sanity's API. It only points the build at a proxy or a local mock.

## Fonts

- Files live in `public/fonts`.
- Clarenville stands in for RB Vitruv on the header name only. The rest of the header, the captions and the tags use TWK Lausanne.
- The TWK Lausanne 100 weight is not included yet, so the plus sign uses 300.
