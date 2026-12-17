// Optional public links for the Community Edition page.
//
// Each is rendered only when it is configured with a valid http(s) URL, so a
// visitor never sees a broken button, a placeholder or an unverified payment
// destination. Setting VITE_FUNDING_URL is the owner's explicit approval to
// show a sponsorship link.

function asPublicUrl(value: unknown): string | null {
  const raw = typeof value === 'string' ? value.trim() : ''
  if (!raw) return null
  try {
    const url = new URL(raw)
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
    return url.toString()
  } catch {
    return null
  }
}

const env = import.meta.env as Record<string, string | undefined>

export const fundingUrl = asPublicUrl(env.VITE_FUNDING_URL)
export const publicRepositoryUrl = asPublicUrl(env.VITE_PUBLIC_REPOSITORY_URL)
const contactEmail = env.VITE_SUPPORT_EMAIL?.trim() ?? ''
export const operationsContact = /^[^\s@?&#]+@[^\s@?&#]+\.[^\s@?&#]+$/.test(contactEmail) ? contactEmail : ''
