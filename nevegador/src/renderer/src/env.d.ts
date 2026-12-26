/// <reference types="vite/client" />

import type { BrowserHistoryAPI } from '../../preload/types'

declare global {
  interface Window {
    browserHistory: BrowserHistoryAPI
  }
}

export {}
