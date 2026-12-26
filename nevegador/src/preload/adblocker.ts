import { DOMMonitor, type FeaturesUpdate } from '@ghostery/adblocker-content'
import { ipcRenderer } from 'electron'

const channel = 'browser:adblock:inject-cosmetics'
const blockedResourceChannel = 'browser:adblock:blocked-resource'
const resourceSelector = 'iframe[src], img[src], img[srcset]'
const collapsedAttribute = 'data-browser-adblock-collapsed'
const nonVisualTags = new Set(['SCRIPT', 'SOURCE', 'STYLE', 'TEMPLATE'])
const standardAdDimensions = new Set([
  '200x200',
  '250x250',
  '300x250',
  '336x280',
  '468x60',
  '728x90',
  '970x90',
  '970x250',
  '120x600',
  '160x600',
  '300x600',
  '320x50',
  '320x100'
])
const adMarkerPattern =
  /(?:^|[\s_-])(?:ad|ads|advert|advertisement|sponsor|sponsored)(?:$|[\s_-])|adsbygoogle|gpt[-_]?ad|google[-_]?ads/i

interface BlockedResourceMessage {
  url: string
  resourceType: 'image' | 'subFrame'
}

type BlockedResourceType = BlockedResourceMessage['resourceType']

function injectCosmeticFilters(data?: FeaturesUpdate): void {
  void ipcRenderer.invoke(channel, window.location.href, data).catch((error: unknown) => {
    console.error('No se pudieron aplicar los filtros visuales de esta página:', error)
  })
}

function normalizeResourceUrl(value: string): string | undefined {
  try {
    const url = new URL(value, document.baseURI)
    url.hash = ''
    return url.href
  } catch {
    return undefined
  }
}

function getResourceUrls(element: Element): string[] {
  const values =
    element instanceof HTMLIFrameElement
      ? [element.getAttribute('src') ?? '']
      : element instanceof HTMLImageElement
        ? [element.currentSrc, element.src, element.getAttribute('src') ?? '']
        : []
  return [...new Set(values.map(normalizeResourceUrl).filter((url): url is string => !!url))]
}

function hasAdvertisementMarker(element: Element): boolean {
  if (
    ['data-ad-slot', 'data-ad-client', 'data-ad-unit', 'data-google-query-id'].some((attribute) =>
      element.hasAttribute(attribute)
    )
  ) {
    return true
  }

  const markerText = [
    element.getAttribute('id') ?? '',
    element.getAttribute('class') ?? '',
    element.getAttribute('name') ?? '',
    element.getAttribute('aria-label') ?? '',
    element.getAttribute('title') ?? ''
  ].join(' ')
  return adMarkerPattern.test(markerText)
}

function isAdvertisementMarked(element: Element): boolean {
  let current: Element | null = element
  for (let depth = 0; current && depth < 4; depth += 1, current = current.parentElement) {
    if (hasAdvertisementMarker(current)) return true
  }
  return false
}

function hasStandardAdDimensions(element: HTMLIFrameElement): boolean {
  const width = Number(element.getAttribute('width'))
  const height = Number(element.getAttribute('height'))
  return (
    Number.isFinite(width) &&
    Number.isFinite(height) &&
    standardAdDimensions.has(`${width}x${height}`)
  )
}

function isKnownVideoFrame(element: HTMLIFrameElement): boolean {
  try {
    const hostname = new URL(element.src, document.baseURI).hostname.toLowerCase()
    return [
      'youtube.com',
      'youtube-nocookie.com',
      'youtu.be',
      'vimeo.com',
      'twitch.tv',
      'dailymotion.com'
    ].some((domain) => hostname === domain || hostname.endsWith(`.${domain}`))
  } catch {
    return false
  }
}

function hideElement(element: Element): void {
  element.setAttribute(collapsedAttribute, '')
  if (element instanceof HTMLElement) element.style.setProperty('display', 'none', 'important')
}

function canCollapseContainer(container: Element, child: Element): boolean {
  if (container === document.body || container === document.documentElement) return false
  if (container.querySelector('video, audio')) return false

  const text = container.textContent?.trim() ?? ''
  if (text && !/^(?:advertisement|sponsored|ad)$/i.test(text)) return false

  const children = [...container.children].filter((element) => !nonVisualTags.has(element.tagName))
  if (children.length === 0) return false
  if (children.length === 1 && children[0] === child) return true

  return (
    hasAdvertisementMarker(container) &&
    children.every(
      (element) =>
        element === child ||
        element.hasAttribute(collapsedAttribute) ||
        hasAdvertisementMarker(element)
    )
  )
}

function collapseAdElement(element: Element): void {
  if (element instanceof HTMLIFrameElement && isKnownVideoFrame(element)) return
  if (element instanceof HTMLImageElement && !isAdvertisementMarked(element)) {
    return
  }

  hideElement(element)
  let child = element
  for (let depth = 0; depth < 3; depth += 1) {
    const parent = child.parentElement
    if (!parent || !canCollapseContainer(parent, child)) break
    hideElement(parent)
    child = parent
  }
}

function processResourceElements(
  root: Element,
  blockedResources: Map<string, Set<BlockedResourceType>>
): void {
  const elements = [
    ...(root.matches(resourceSelector) ? [root] : []),
    ...root.querySelectorAll(resourceSelector)
  ]

  for (const element of elements) {
    const requiredType =
      element instanceof HTMLIFrameElement
        ? 'subFrame'
        : element instanceof HTMLImageElement
          ? 'image'
          : undefined
    if (!requiredType) continue

    const requestWasBlocked = getResourceUrls(element).some(
      (url) => blockedResources.get(url)?.has(requiredType) ?? false
    )
    const markedAdFrame =
      element instanceof HTMLIFrameElement &&
      hasStandardAdDimensions(element) &&
      isAdvertisementMarked(element)
    if (requestWasBlocked || markedAdFrame) collapseAdElement(element)
  }
}

if (window === window.top && /^https?:\/\//i.test(window.location.href)) {
  let domMonitor: DOMMonitor | null = null
  const blockedResources = new Map<string, Set<BlockedResourceType>>()
  let scanScheduled = false

  const scheduleBlockedResourceScan = (): void => {
    if (scanScheduled) return
    scanScheduled = true
    window.requestAnimationFrame(() => {
      scanScheduled = false
      if (document.documentElement) {
        processResourceElements(document.documentElement, blockedResources)
      }
    })
  }

  ipcRenderer.on(blockedResourceChannel, (_event, message: BlockedResourceMessage) => {
    if (
      !message ||
      typeof message.url !== 'string' ||
      (message.resourceType !== 'image' && message.resourceType !== 'subFrame')
    ) {
      return
    }
    const url = normalizeResourceUrl(message.url)
    if (!url) return
    if (!blockedResources.has(url) && blockedResources.size >= 512) {
      const oldestUrl = blockedResources.keys().next().value
      if (typeof oldestUrl === 'string') blockedResources.delete(oldestUrl)
    }
    const types = blockedResources.get(url) ?? new Set<BlockedResourceType>()
    types.add(message.resourceType)
    blockedResources.set(url, types)
    scheduleBlockedResourceScan()
  })

  injectCosmeticFilters()

  window.addEventListener(
    'DOMContentLoaded',
    () => {
      domMonitor = new DOMMonitor((update) => {
        if (update.type === 'features') injectCosmeticFilters(update)
        else {
          for (const element of update.elements) {
            processResourceElements(element, blockedResources)
          }
        }
      })
      domMonitor.queryAll(window)
      domMonitor.start(window)
    },
    { once: true, passive: true }
  )

  window.addEventListener(
    'unload',
    () => {
      domMonitor?.stop()
      domMonitor = null
    },
    { once: true, passive: true }
  )
}
