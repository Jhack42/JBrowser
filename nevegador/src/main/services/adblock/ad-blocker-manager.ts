import { ElectronBlocker, adsAndTrackingLists } from '@ghostery/adblocker-electron'
import { parse } from 'tldts-experimental'
import { app, ipcMain, webContents, type Session } from 'electron'
import { mkdir, readFile, rename, stat, writeFile } from 'fs/promises'
import { join } from 'path'
import type { AdBlockSettings, AdBlockStatus } from '../../../preload/types'

interface CosmeticUpdateMessage {
  classes?: string[]
  hrefs?: string[]
  ids?: string[]
  lifecycle?: string
}

interface BlockedResourceMessage {
  url: string
  resourceType: 'image' | 'subFrame'
}

const cacheMaxAge = 7 * 24 * 60 * 60 * 1000
const adBlockChannels = {
  injectCosmetics: 'browser:adblock:inject-cosmetics',
  blockedResource: 'browser:adblock:blocked-resource'
} as const

export class AdBlockerManager {
  private blocker: ElectronBlocker | undefined
  private preloadScriptId: string | undefined
  private status: AdBlockStatus = { state: 'loading' }
  private settings: AdBlockSettings = { network: true, cosmetic: true, advanced: true }

  constructor(private readonly browserSession: Session) {}

  async initialize(): Promise<void> {
    const cachePath = join(app.getPath('userData'), 'adblocker-engine.bin')
    let cachedBuffer: Buffer | undefined

    try {
      await mkdir(app.getPath('userData'), { recursive: true })
      cachedBuffer = await readFile(cachePath)
      const cacheAge = Date.now() - (await stat(cachePath)).mtimeMs
      if (cacheAge >= 0 && cacheAge < cacheMaxAge) {
        try {
          this.blocker = ElectronBlocker.deserialize(cachedBuffer)
        } catch (error) {
          console.error(
            'La caché del bloqueador está dañada; se descargarán filtros nuevos.',
            error
          )
        }
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        console.error('No se pudo leer la caché del bloqueador:', error)
      }
    }

    if (!this.blocker) {
      try {
        const fetchWithTimeout = (url: string): Promise<Response> =>
          fetch(url, { signal: AbortSignal.timeout(15_000) })
        this.blocker = await ElectronBlocker.fromLists(fetchWithTimeout, adsAndTrackingLists, {
          enableCompression: true,
          loadNetworkFilters: true,
          loadCosmeticFilters: true,
          loadExtendedSelectors: true,
          enableMutationObserver: true
        })
        const temporaryPath = `${cachePath}.${process.pid}.tmp`
        await writeFile(temporaryPath, this.blocker.serialize())
        await rename(temporaryPath, cachePath)
      } catch (error) {
        if (cachedBuffer) {
          try {
            this.blocker = ElectronBlocker.deserialize(cachedBuffer)
            this.status = {
              state: 'ready',
              message: 'No se pudieron actualizar los filtros; se usarán las listas guardadas.'
            }
            console.error(
              'No se pudieron actualizar los filtros; se usará la caché anterior.',
              error
            )
          } catch (cacheError) {
            console.error('No se pudo recuperar la caché anterior del bloqueador:', cacheError)
          }
        } else {
          this.status = {
            state: 'error',
            message: `No se pudieron cargar las listas de protección: ${error instanceof Error ? error.message : 'error de red'}.`
          }
          console.error('No se pudieron cargar los filtros del bloqueador:', error)
          return
        }
      }
    }

    if (!this.blocker) {
      this.status = {
        state: 'error',
        message: 'No se pudo iniciar el motor de protección.'
      }
      return
    }

    try {
      this.registerRequestHandlers(this.blocker)
      this.registerCosmeticHandler(this.blocker)
      this.updateCosmeticPreload()
      if (this.status.state === 'loading') this.status = { state: 'ready' }
    } catch (error) {
      this.status = {
        state: 'error',
        message: `No se pudo activar el motor de protección: ${error instanceof Error ? error.message : 'error interno'}.`
      }
      console.error('No se pudo activar el motor de protección:', error)
    }
  }

  getStatus(): AdBlockStatus {
    return this.status
  }

  setSettings(settings: AdBlockSettings): void {
    this.settings = { ...settings }
    if (this.blocker) this.updateCosmeticPreload()
  }

  private updateCosmeticPreload(): void {
    if (this.settings.cosmetic || this.settings.advanced) {
      if (this.preloadScriptId === undefined) {
        this.preloadScriptId = this.browserSession.registerPreloadScript({
          type: 'frame',
          filePath: join(__dirname, '../preload/adblocker.js')
        })
      }
    } else if (this.preloadScriptId !== undefined) {
      this.browserSession.unregisterPreloadScript(this.preloadScriptId)
      this.preloadScriptId = undefined
    }
  }

  private registerRequestHandlers(blocker: ElectronBlocker): void {
    this.browserSession.webRequest.onBeforeRequest(
      { urls: ['<all_urls>'] },
      (details, callback) => {
        if (!this.settings.network || !/^https?:\/\//i.test(details.url)) {
          callback({})
          return
        }
        blocker.onBeforeRequest(details, (response) => {
          if (
            (response.cancel || response.redirectURL) &&
            (this.settings.cosmetic || this.settings.advanced)
          ) {
            this.notifyBlockedResource(details)
          }
          callback(response)
        })
      }
    )

    this.browserSession.webRequest.onHeadersReceived(
      { urls: ['<all_urls>'] },
      (details, callback) => {
        if (!this.settings.network || !/^https?:\/\//i.test(details.url)) {
          callback({})
          return
        }
        blocker.onHeadersReceived(details, callback)
      }
    )
  }

  private notifyBlockedResource(details: Electron.OnBeforeRequestListenerDetails): void {
    if (details.resourceType !== 'image' && details.resourceType !== 'subFrame') return

    const contents =
      details.webContents ??
      (typeof details.webContentsId === 'number' ? webContents.fromId(details.webContentsId) : null)
    if (!contents || contents.isDestroyed()) return

    const message: BlockedResourceMessage = {
      url: details.url,
      resourceType: details.resourceType
    }
    try {
      contents.send(adBlockChannels.blockedResource, message)
    } catch (error) {
      console.error('No se pudo notificar un recurso publicitario bloqueado:', error)
    }
  }

  private registerCosmeticHandler(blocker: ElectronBlocker): void {
    ipcMain.handle(
      adBlockChannels.injectCosmetics,
      async (event, url: string, message?: CosmeticUpdateMessage): Promise<void> => {
        const settings = this.settings
        if (!settings.cosmetic && !settings.advanced) return

        let pageUrl: URL
        try {
          pageUrl = new URL(url)
          if (pageUrl.protocol !== 'http:' && pageUrl.protocol !== 'https:') return
          const senderUrl = new URL(event.sender.getURL())
          if (
            senderUrl.protocol !== 'http:' &&
            senderUrl.protocol !== 'https:' &&
            senderUrl.protocol !== 'about:'
          ) {
            return
          }
        } catch {
          return
        }

        const parsed = parse(pageUrl.href)
        const isFirstRun = message === undefined
        const result = blocker.getCosmeticsFilters({
          domain: parsed.domain,
          hostname: parsed.hostname ?? pageUrl.hostname,
          url: pageUrl.href,
          classes: message?.classes,
          hrefs: message?.hrefs,
          ids: message?.ids,
          getBaseRules: isFirstRun,
          getInjectionRules: isFirstRun,
          getExtendedRules: settings.advanced,
          getRulesFromHostname: isFirstRun,
          getRulesFromDOM: !isFirstRun,
          callerContext: {
            frameId: event.frameId,
            processId: event.processId,
            lifecycle: message?.lifecycle
          }
        })

        if (result.active === false) return
        if (settings.cosmetic && result.styles.length > 0) {
          await event.sender.insertCSS(result.styles, { cssOrigin: 'user' })
        }
        if (settings.advanced) {
          for (const script of result.scripts) {
            try {
              await event.sender.executeJavaScript(script, true)
            } catch (error) {
              console.error('Falló la aplicación de un filtro avanzado:', error)
            }
          }
        }
      }
    )
  }
}
