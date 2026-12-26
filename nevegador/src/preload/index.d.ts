import type {
  BrowserAPI,
  BrowserHomeAPI,
  BrowserPersistentWallpaperAPI,
  ElectronAPI
} from './types'

declare global {
  interface Window {
    electron: ElectronAPI
    browser: BrowserAPI
    browserHome: BrowserHomeAPI
    browserPersistentWallpaper: BrowserPersistentWallpaperAPI
  }
}
