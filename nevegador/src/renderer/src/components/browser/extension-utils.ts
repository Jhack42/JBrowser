export function isChromeWebStoreDetail(urlText: string): boolean {
  try {
    const url = new URL(urlText)
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return false
    const parts = url.pathname.split('/').filter(Boolean)
    const id = parts.at(-1) ?? ''
    return (
      /^[a-p]{32}$/.test(id) &&
      ((url.hostname === 'chromewebstore.google.com' &&
        parts.length === 3 &&
        parts[0] === 'detail') ||
        (url.hostname === 'chrome.google.com' &&
          parts.length === 4 &&
          parts[0] === 'webstore' &&
          parts[1] === 'detail'))
    )
  } catch {
    return false
  }
}
