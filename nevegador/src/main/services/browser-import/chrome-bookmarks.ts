import type { BrowserBookmark } from '../../../preload/types'
import { isWebUrl, readChromeJson } from './chrome-sqlite'

interface ChromeBookmarkNode {
  type?: unknown
  name?: unknown
  url?: unknown
  children?: unknown
  roots?: unknown
}

function isBookmarkNode(value: unknown): value is ChromeBookmarkNode {
  return typeof value === 'object' && value !== null
}

function collectBookmarks(
  node: unknown,
  folders: string[],
  output: BrowserBookmark[],
  seenUrls: Set<string>
): void {
  if (!isBookmarkNode(node)) return

  if (node.type === 'url' && typeof node.url === 'string' && isWebUrl(node.url)) {
    if (seenUrls.has(node.url)) return
    seenUrls.add(node.url)
    output.push({
      title: typeof node.name === 'string' && node.name.trim() ? node.name.trim() : node.url,
      url: node.url,
      ...(folders.length ? { folderPath: folders.join(' / ') } : {})
    })
    return
  }

  if (node.type !== 'folder' || !Array.isArray(node.children)) return
  const folderName = typeof node.name === 'string' && node.name.trim() ? node.name.trim() : ''
  const nextFolders = folderName ? [...folders, folderName] : folders
  for (const child of node.children) collectBookmarks(child, nextFolders, output, seenUrls)
}

export function readChromeBookmarks(profilePath: string): BrowserBookmark[] {
  const parsed = readChromeJson(profilePath, 'Bookmarks')
  if (!isBookmarkNode(parsed) || !isBookmarkNode(parsed.roots)) {
    throw new Error('El archivo de marcadores de Chrome no tiene un formato válido.')
  }

  const output: BrowserBookmark[] = []
  const seenUrls = new Set<string>()
  const roots = parsed.roots
  const rootLabels: Record<string, string> = {
    bookmark_bar: 'Barra de marcadores',
    other: 'Otros marcadores',
    synced: 'Marcadores sincronizados'
  }
  for (const [rootKey, root] of Object.entries(roots)) {
    if (!isBookmarkNode(root) || !Array.isArray(root.children)) continue
    const rootName =
      typeof root.name === 'string' && root.name.trim()
        ? root.name.trim()
        : rootLabels[rootKey] ?? ''
    for (const child of root.children) {
      collectBookmarks(child, rootName ? [rootName] : [], output, seenUrls)
    }
  }
  return output
}
