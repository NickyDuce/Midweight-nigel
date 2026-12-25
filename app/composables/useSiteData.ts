import {fetchSiteData} from '../lib/sanity'

/*
 * The site's content from Sanity, fetched once and shared by the shell and the pages. Every caller comes through here,
 * so they all use one key with one handler (Nuxt warns, NUXT_E3004, when a key is given different handlers).
 */
export function useSiteData() {
  const config = useRuntimeConfig()
  return useAsyncData('site-data', () =>
    fetchSiteData(String(config.public.sanityProjectId), String(config.public.sanityDataset), String(config.public.sanityApiHost)),
  )
}
