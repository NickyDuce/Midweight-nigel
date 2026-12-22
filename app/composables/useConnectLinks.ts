import {computed, onBeforeUnmount, ref} from 'vue'

/**
 * The Lets Connect links, shared by the desktop shell (SiteShell.vue) and the mobile shell (MobileShell.vue): the
 * Instagram address, the LinkedIn link from the site settings, and the email copy with its "Copied" word.
 */
export function useConnectLinks(
  settings: () => {instagramHandle?: string; email: string; linkedinUrl?: string},
) {
  const instagramUrl = computed(
    () => `https://instagram.com/${String(settings().instagramHandle ?? '').replace(/^@/, '')}`,
  )

  // The LinkedIn link comes from the site settings. Until a URL is entered there, the item stays unavailable.
  const linkedinUrl = computed(() => String(settings().linkedinUrl ?? '').trim())

  const copied = ref(false)
  let copiedTimer: ReturnType<typeof setTimeout> | undefined

  // Copies the address and says so for a moment. A browser that refuses the clipboard changes nothing.
  async function copyEmail() {
    try {
      await navigator.clipboard.writeText(settings().email)
      copied.value = true
      clearTimeout(copiedTimer)
      copiedTimer = setTimeout(() => (copied.value = false), 1600)
    } catch {
      // The clipboard was refused.
    }
  }

  onBeforeUnmount(() => clearTimeout(copiedTimer))

  return {instagramUrl, linkedinUrl, copied, copyEmail}
}
