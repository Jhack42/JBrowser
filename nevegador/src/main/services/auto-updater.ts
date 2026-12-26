import { app } from 'electron'
import { autoUpdater } from 'electron-updater'
import type { BrowserUpdateErrorStage, BrowserUpdateState } from '../../preload/types'
import {
  classifyUpdateError,
  getSafeTechnicalMessage,
  updateErrorMessage
} from './update-error-classifier.mjs'

const STARTUP_CHECK_DELAY_MS = 3_000
const RELEASE_NOTES_LIMIT = 8_000

function getReleaseNotes(value: unknown): string | undefined {
  if (typeof value === 'string') return value.slice(0, RELEASE_NOTES_LIMIT)
  if (!Array.isArray(value)) return undefined

  const notes = value
    .map((item: unknown) => {
      if (!item || typeof item !== 'object' || !('note' in item)) return ''
      const note = typeof item.note === 'string' ? item.note : ''
      const version = 'version' in item && typeof item.version === 'string' ? item.version : ''
      return version ? `${version}\n${note}` : note
    })
    .filter(Boolean)
    .join('\n\n')

  return notes ? notes.slice(0, RELEASE_NOTES_LIMIT) : undefined
}

function isSupportedUpdateTarget(): boolean {
  return (
    app.isPackaged &&
    process.platform === 'win32' &&
    process.arch === 'x64' &&
    !process.env['PORTABLE_EXECUTABLE_DIR']
  )
}

export class AutoUpdaterService {
  private readonly listeners = new Set<(state: BrowserUpdateState) => void>()
  private checkPromise: Promise<BrowserUpdateState> | undefined
  private installRequested = false
  private readonly supported = isSupportedUpdateTarget()
  private state: BrowserUpdateState = {
    status: this.supported ? 'idle' : 'unsupported',
    supported: this.supported,
    currentVersion: app.getVersion(),
    ...(!this.supported
      ? {
          message:
            'Las actualizaciones automáticas están disponibles en la versión instalada de Windows (NSIS), no en desarrollo ni en la versión portable.'
        }
      : {})
  }

  constructor() {
    if (!this.supported) return

    autoUpdater.autoDownload = true
    autoUpdater.autoInstallOnAppQuit = false
    autoUpdater.on('checking-for-update', () => {
      this.setState({ ...this.state, status: 'checking', checkedAt: Date.now() })
    })
    autoUpdater.on('update-available', (info) => {
      this.setState({
        ...this.state,
        status: 'available',
        latestVersion: info.version,
        releaseDate: info.releaseDate,
        releaseNotes: getReleaseNotes(info.releaseNotes),
        progressPercent: 0,
        transferredBytes: 0,
        totalBytes: 0,
        message: undefined,
        errorStage: undefined,
        errorCode: undefined
      })
    })
    autoUpdater.on('update-not-available', (info) => {
      this.setState({
        ...this.state,
        status: 'up-to-date',
        latestVersion: info.version,
        checkedAt: Date.now(),
        progressPercent: undefined,
        transferredBytes: undefined,
        totalBytes: undefined,
        message: undefined,
        errorStage: undefined,
        errorCode: undefined
      })
    })
    autoUpdater.on('download-progress', (progress) => {
      const progressPercent = Number.isFinite(progress.percent)
        ? Math.min(100, Math.max(0, progress.percent))
        : 0
      this.setState({
        ...this.state,
        status: 'downloading',
        progressPercent,
        transferredBytes: Number.isFinite(progress.transferred) ? progress.transferred : 0,
        totalBytes: Number.isFinite(progress.total) ? progress.total : 0,
        message: undefined,
        errorStage: undefined,
        errorCode: undefined
      })
    })
    autoUpdater.on('update-downloaded', (info) => {
      this.setState({
        ...this.state,
        status: 'downloaded',
        latestVersion: info.version,
        releaseDate: info.releaseDate,
        releaseNotes: getReleaseNotes(info.releaseNotes),
        progressPercent: 100,
        checkedAt: Date.now(),
        message: undefined,
        errorStage: undefined,
        errorCode: undefined
      })
    })
    autoUpdater.on('error', (error) => {
      const stage: BrowserUpdateErrorStage = this.installRequested
        ? 'install'
        : this.state.status === 'available' || this.state.status === 'downloading'
          ? 'download'
          : 'check'
      this.reportError(error, stage)
    })
  }

  getState(): BrowserUpdateState {
    return { ...this.state }
  }

  onStateUpdated(listener: (state: BrowserUpdateState) => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  scheduleStartupCheck(): void {
    if (!this.supported) return
    setTimeout(() => {
      void this.checkForUpdates()
    }, STARTUP_CHECK_DELAY_MS)
  }

  checkForUpdates(): Promise<BrowserUpdateState> {
    if (!this.supported) return Promise.resolve(this.getState())
    if (this.checkPromise) return this.checkPromise
    if (
      this.state.status === 'available' ||
      this.state.status === 'downloading' ||
      this.state.status === 'downloaded'
    ) {
      return Promise.resolve(this.getState())
    }

    this.setState({
      ...this.state,
      status: 'checking',
      checkedAt: Date.now(),
      progressPercent: undefined,
      transferredBytes: undefined,
      totalBytes: undefined,
      message: undefined,
      errorStage: undefined,
      errorCode: undefined
    })

    try {
      const check = autoUpdater.checkForUpdates()
      const pending = check
        .then(() => this.getState())
        .catch((error: unknown) => {
          const stage = this.state.errorStage ?? 'check'
          this.reportError(error, stage)
          return this.getState()
        })
        .finally(() => {
          if (this.checkPromise === pending) this.checkPromise = undefined
        })
      this.checkPromise = pending
      return pending
    } catch (error) {
      this.reportError(error, 'check')
      return Promise.resolve(this.getState())
    }
  }

  installUpdate(): void {
    if (!this.supported || this.state.status !== 'downloaded') {
      throw new Error('No hay una actualización descargada y lista para instalar.')
    }
    this.installRequested = true
    try {
      autoUpdater.quitAndInstall(false, true)
    } catch (error) {
      this.installRequested = false
      this.reportError(error, 'install')
    }
  }

  installationCancelled(): void {
    if (this.state.status !== 'downloaded') return
    this.setState({
      ...this.state,
      message: updateErrorMessage('cancelled'),
      errorCode: 'cancelled'
    })
  }

  private reportError(error: unknown, stage: BrowserUpdateErrorStage): void {
    const errorCode = classifyUpdateError(error, stage)
    console.error(`[auto-updater:${errorCode}] ${getSafeTechnicalMessage(error)}`)
    this.installRequested = false
    this.setState({
      ...this.state,
      status: 'error',
      checkedAt: Date.now(),
      errorStage: stage,
      errorCode,
      message: updateErrorMessage(errorCode)
    })
  }

  private setState(state: BrowserUpdateState): void {
    this.state = state
    const snapshot = this.getState()
    for (const listener of this.listeners) listener(snapshot)
  }
}
