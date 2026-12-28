import type {
  BrowserAPI,
  BrowserHomeAPI,
  BrowserPersistentWallpaperAPI,
  BrowserSettingsAPI,
  ElectronAPI
} from './types'

declare global {
  interface Window {
    electron: ElectronAPI
    browser: BrowserAPI
    browserHome: BrowserHomeAPI
    browserSettings: BrowserSettingsAPI
    browserPersistentWallpaper: BrowserPersistentWallpaperAPI
  }
}
