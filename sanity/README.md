# Sanity studio for the portfolio

Schema and studio config, built from the "Sanity content architecture" page in Notion. That page is still awaiting approval.

## What's here

- `sanity.config.ts`: studio config with the Structure tool, Vision and the Mux input plugin.
- `structure.ts`: the two singletons (Site settings, About page) and the list views.
- `schemaTypes/documents/`: `siteSettings`, `about`, `homeCard`, `project`, `client`.
- `schemaTypes/objects/`: `imageWithAlt`, `aboutSection`, `aboutMedia`, `projectSection`.

## Setup, in order

1. Create a Sanity project at sanity.io/manage and copy its project ID.
2. Create a Mux account and an API access token with Mux Video permissions. The Mux plugin asks for the token and secret the first time you open the studio.
3. Copy `.env.example` to `.env` and fill in `SANITY_STUDIO_PROJECT_ID` and `SANITY_STUDIO_DATASET`.
4. Run `npm install` if you haven't already.
5. Run `npm run dev`. The studio opens at http://localhost:3333.
6. In the studio, open the Mux setup screen and add the token and secret.
7. Fill in Site settings and the About page. Both are singletons, so each exists only once. Paste the copy from the Notion microsite page.
8. Add the clients and home cards. Add projects as mock content until real ones are supplied.
9. Run `npm run deploy` to host the studio. This needs you to be logged in to Sanity.
10. Connect the Astro site afterwards using the queries in the Notion page.

## Notes

- `homeCard` points to an About section by its `sectionNumber` (for example `01`). About sections are fields on the About document, not separate documents, so a reference isn't possible.
- Video fields use the `mux.video` type. The Mux plugin stores a reference to the Mux asset, so video files stay out of Sanity's asset storage.
- Card colours are set in the front-end code, not in the CMS.
- `isLead` on About sections is a placeholder. Confirm how the design uses it before the front end relies on it.
