import { ArrowUpRight, Download, Globe2, Puzzle, Settings, Wrench, X } from 'lucide-react'
import { useEffect, type RefObject } from 'react'
import type {
  AdBlockSettings,
  AdBlockStatus,
  AutoplayMode,
  BrowserDownload,
  BrowserImportResult,
  BrowserTab,
  BrowserUpdateState
} from '../../../../preload/types'
import type {
  BrowserAppearanceSettings,
  CinematicLightingRenderer
} from './appearance-settings'
import AboutPanel from './AboutPanel'
import ExtensionManagerPanel from './ExtensionManagerPanel'

export interface BookmarkItem {
  title: string
  url: string
  folderPath?: string
  lastVisited?: number
}

interface BrowserViewportProps {
  isFloating: boolean
  viewportRef: RefObject<HTMLDivElement | null>
  tab: BrowserTab | undefined
  internalPage: string | null
  onNavigate: (url: string) => void
  onClosePanel: () => void
  bookmarks: BookmarkItem[]
  downloads: BrowserDownload[]
  adBlockSettings: AdBlockSettings
  adBlockStatus: AdBlockStatus
  adBlockNotice: string
  adBlockApplying: boolean
  autoplayMode: AutoplayMode
  autoplayNotice: string
  appearanceSettings: BrowserAppearanceSettings
  cinematicLightingRenderer: CinematicLightingRenderer
  searchEngineName: string
  homeUrl: string
  storeInstallRequest: number
  updateState: BrowserUpdateState | null
  updateActionError: string
  onAdBlockSettingsChange: (settings: AdBlockSettings) => void
  onAutoplayModeChange: (mode: AutoplayMode) => void
  onAppearanceSettingsChange: (settings: BrowserAppearanceSettings) => void
  onCinematicLightingRendererChange: (renderer: CinematicLightingRenderer) => void
  onImportComplete: (result: BrowserImportResult) => Promise<void>
  onCheckForUpdates: () => void
  onInstallUpdate: () => void
}

const panelDetails: Record<string, { title: string; subtitle: string; icon: typeof Download }> = {
  downloads: {
    title: 'Descargas',
    subtitle: 'Consulta el progreso de los archivos que descargaste.',
    icon: Download
  },
  bookmarks: {
    title: 'Marcadores',
    subtitle: 'Tus páginas guardadas para volver más tarde.',
    icon: Globe2
  },
  settings: {
    title: 'Configuración',
    subtitle: 'Personaliza tu experiencia de navegación.',
    icon: Settings
  },
  devtools: {
    title: 'Herramientas de desarrollador',
    subtitle: 'Inspecciona la página web activa.',
    icon: Wrench
  },
  about: {
    title: 'Acerca de Navegador',
    subtitle: 'Una forma más tranquila de explorar la web.',
    icon: Globe2
  },
  extensions: {
    title: 'Extensiones',
    subtitle: 'Instala y administra extensiones compatibles con Electron.',
    icon: Puzzle
  }
}

function BrowserViewport({
  isFloating,
  viewportRef,
  tab,
  internalPage,
  onNavigate,
  onClosePanel,
  bookmarks,
  downloads,
  storeInstallRequest,
  updateState,
  updateActionError,
  onCheckForUpdates,
  onInstallUpdate
}: BrowserViewportProps): React.JSX.Element {
  const page = internalPage ? panelDetails[internalPage] : undefined
  const Icon = page?.icon
  const entries = internalPage === 'bookmarks' ? bookmarks : []
  const internalPageClassName = isFloating
    ? 'internal-page absolute inset-y-5 left-1/2 z-10 w-[min(820px,calc(100%_-_32px))] max-h-[calc(100%_-_40px)] -translate-x-1/2 overflow-auto rounded-2xl border border-white/[0.075] bg-[#232428]/95 p-6 shadow-[0_14px_42px_rgba(0,0,0,0.48)] backdrop-blur-xl'
    : 'internal-page mx-auto h-full w-[min(820px,calc(100%_-_64px))] overflow-auto py-[54px]'
  const formatBytes = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`
    const units = ['KB', 'MB', 'GB']
    let value = bytes / 1024
    let unit = 0
    while (value >= 1024 && unit < units.length - 1) {
      value /= 1024
      unit += 1
    }
    return `${value.toFixed(1)} ${units[unit]}`
  }

  useEffect(() => {
    if (!isFloating) return
    const closeOnOutsidePointer = (event: PointerEvent): void => {
      if (event.target instanceof Element && !event.target.closest('.internal-page')) {
        onClosePanel()
      }
    }
    const closeOnEscape = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClosePanel()
    }
    document.addEventListener('pointerdown', closeOnOutsidePointer)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsidePointer)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [isFloating, onClosePanel])

  return (
    <div
      className={`browser-viewport${tab?.url ? ' has-page' : ''}${isFloating ? ' has-overlay' : ''}`}
      ref={viewportRef}
    >
      {page ? (
        <main className={internalPageClassName}>
          <div className="internal-page-header">
            <div className="internal-page-heading">
              <span className="internal-page-icon">{Icon && <Icon size={20} />}</span>
              <div>
                <h1>{page.title}</h1>
                <p>{page.subtitle}</p>
              </div>
            </div>
            <button
              aria-label="Cerrar"
              className="icon-button"
              onClick={onClosePanel}
              type="button"
            >
              <X size={17} />
            </button>
          </div>
          {entries.length ? (
            <div className="internal-entry-list">
              {entries.map((entry) => (
                <button
                  className="internal-entry"
                  key={entry.url}
                  onClick={() => onNavigate(entry.url)}
                  type="button"
                >
                  <Globe2 size={17} />
                  <span>
                    <strong>{entry.title}</strong>
                    <small>{entry.url}</small>
                    {entry.folderPath && (
                      <small className="internal-entry-folder">{entry.folderPath}</small>
                    )}
                  </span>
                  <ArrowUpRight size={16} />
                </button>
              ))}
            </div>
          ) : internalPage === 'bookmarks' ? (
            <p className="empty-panel">
              Guarda una página con la estrella de la barra de direcciones.
            </p>
          ) : internalPage === 'extensions' ? (
            <ExtensionManagerPanel
              currentUrl={tab?.url ?? ''}
              storeInstallRequest={storeInstallRequest}
            />
          ) : internalPage === 'about' ? (
            <AboutPanel
              actionError={updateActionError}
              onCheckForUpdates={onCheckForUpdates}
              onInstallUpdate={onInstallUpdate}
              updateState={updateState}
            />
          ) : internalPage === 'devtools' ? (
            <p className="empty-panel">
              Abre las herramientas para la página activa desde este menú cuando estés navegando.
            </p>
          ) : internalPage === 'downloads' && downloads.length ? (
            <div className="download-list">
              {downloads.map((download) => (
                <div className="download-entry" key={download.id}>
                  <Download size={17} />
                  <span className="download-details">
                    <strong>{download.filename}</strong>
                    <small>
                      {download.status === 'progressing'
                        ? `${formatBytes(download.receivedBytes)}${download.totalBytes ? ` de ${formatBytes(download.totalBytes)}` : ''}`
                        : download.status === 'completed'
                          ? `Completada · ${download.path || download.url}`
                          : download.status === 'cancelled'
                            ? 'Cancelada'
                            : 'Interrumpida'}
                    </small>
                    {download.status === 'progressing' && download.totalBytes > 0 && (
                      <span className="download-progress">
                        <i
                          style={{
                            width: `${Math.min(100, (download.receivedBytes / download.totalBytes) * 100)}%`
                          }}
                        />
                      </span>
                    )}
                  </span>
                </div>
              ))}
            </div>
          ) : internalPage === 'downloads' ? (
            <p className="empty-panel">No hay descargas todavía.</p>
          ) : (
            <div className="about-card">
              <Wrench size={28} />
              <strong>Herramientas del navegador</strong>
              <span>Selecciona una sección desde el menú.</span>
            </div>
          )}
        </main>
      ) : null}
    </div>
  )
}

export default BrowserViewport
