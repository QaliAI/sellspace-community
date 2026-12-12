export function siteOrigin(value) {
  try {
    const url = new globalThis.URL(String(value || '').trim())
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? url.origin : ''
  } catch {
    return ''
  }
}
