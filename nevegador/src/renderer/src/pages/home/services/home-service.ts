import type { BrowserHomeBackground, BrowserHomeShortcut } from '../../../../../preload/types'

export function getBookmarks(): Promise<BrowserHomeShortcut[]> {
  return window.browserHome.getBookmarks()
}

export function onBookmarksUpdated(
  callback: (bookmarks: BrowserHomeShortcut[]) => void
): () => void {
  return window.browserHome.onBookmarksUpdated(callback)
}

export function getBackground(): Promise<BrowserHomeBackground> {
  return window.browserHome.getBackground()
}

export function navigate(input: string): Promise<void> {
  return window.browserHome.navigate(input)
}
