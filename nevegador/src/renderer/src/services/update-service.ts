import type { BrowserUpdateState } from '../../../preload/types'

export const updateService = {
  getState: (): Promise<BrowserUpdateState> => window.browser.getUpdateState(),
  check: (): Promise<BrowserUpdateState> => window.browser.checkForUpdates(),
  install: (): Promise<void> => window.browser.installUpdate(),
  subscribe: (callback: (state: BrowserUpdateState) => void): (() => void) =>
    window.browser.onUpdateStateChanged(callback)
}
