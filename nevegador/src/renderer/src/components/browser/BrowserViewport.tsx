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
import AppearanceSettingsPanel from './AppearanceSettingsPanel'
import AboutPanel from './AboutPanel'
import BrowserImportPanel from './BrowserImportPanel'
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

const autoplayOptions: {
  mode: AutoplayMode
  title: string
  description: string
}[] = [
  {
    mode: 'allow-all',
    title: 'Permitir toda reproducción automática',
    description: 'Permite que los sitios inicien audio y vídeo sin una interacción previa.'
  },
  {
    mode: 'allow-muted',
    title: 'Permitir solo contenido silenciado',
    description:
      'Permite el autoplay silenciado; para reproducir sonido, el documento necesita activación.'
  },
  {
    mode: 'require-interaction',
    title: 'Exigir interacción',
    description: 'Los sitios deben esperar a que interactúes antes de iniciar la reproducción.'
  }
]

const adBlockOptions: {
  key: keyof AdBlockSettings
  title: string
  description: string
}[] = [
  {
    key: 'network',
    title: 'Bloqueo de red',
    description: 'Detiene solicitudes de anuncios y rastreadores antes de descargarlos.'
  },
  {
    key: 'cosmetic',
    title: 'Bloqueo cosmético',
    description: 'Oculta elementos y espacios publicitarios identificados en la página.'
  },
  {
    key: 'advanced',
    title: 'Bloqueo avanzado',
    description:
      'Aplica reglas ampliadas y scriptlets para anuncios integrados y comportamientos complejos.'
  }
]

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
  adBlockSettings,
  adBlockStatus,
  adBlockNotice,
  adBlockApplying,
  autoplayMode,
  autoplayNotice,
  appearanceSettings,
  cinematicLightingRenderer,
  onAutoplayModeChange,
  onAppearanceSettingsChange,
  onCinematicLightingRendererChange,
  searchEngineName,
  homeUrl,
  storeInstallRequest,
  updateState,
  updateActionError,
  onAdBlockSettingsChange,
  onImportComplete,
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
          ) : internalPage === 'settings' ? (
            <div className="settings-page">
              <section className="autoplay-settings-card">
                <h2>Protección contra anuncios</h2>
                <p className="settings-description">
                  Activa cualquier combinación de niveles, incluso solo uno, dos o los tres.
                </p>
                <p
                  className={`adblock-status adblock-status-${adBlockStatus.state}`}
                  role={adBlockStatus.state === 'error' ? 'alert' : 'status'}
                >
                  {adBlockStatus.state === 'loading'
                    ? 'Cargando listas de filtros…'
                    : (adBlockStatus.message ?? 'Motor de filtros listo.')}
                </p>
                <fieldset className="autoplay-options" disabled={adBlockApplying}>
                  <legend>Niveles de protección</legend>
                  {adBlockOptions.map((option) => (
                    <label
                      className={`autoplay-option${adBlockSettings[option.key] ? ' selected' : ''}`}
                      key={option.key}
                    >
                      <input
                        checked={adBlockSettings[option.key]}
                        name={`adblock-${option.key}`}
                        onChange={(event) =>
                          onAdBlockSettingsChange({
                            ...adBlockSettings,
                            [option.key]: event.currentTarget.checked
                          })
                        }
                        type="checkbox"
                      />
                      <span className="autoplay-option-copy">
                        <strong>{option.title}</strong>
                        <small>{option.description}</small>
                      </span>
                    </label>
                  ))}
                </fieldset>
                <p className="settings-note">
                  Se usan listas comunitarias de anuncios y rastreadores. Al cambiar una opción, las
                  pestañas abiertas se recargan para aplicar el cambio.
                </p>
                {adBlockNotice && (
                  <p className="autoplay-settings-notice" role="status">
                    {adBlockNotice}
                  </p>
                )}
              </section>
              <section className="autoplay-settings-card">
                <h2>Privacidad y contenido</h2>
                <p className="settings-description">
                  Reproducción automática: controla si las páginas pueden iniciar contenido
                  multimedia sin que hagas clic primero.
                </p>
                <fieldset className="autoplay-options">
                  <legend>Reproducción automática</legend>
                  {autoplayOptions.map((option) => (
                    <label
                      className={`autoplay-option${autoplayMode === option.mode ? ' selected' : ''}`}
                      key={option.mode}
                    >
                      <input
                        checked={autoplayMode === option.mode}
                        name="autoplay-mode"
                        onChange={() => onAutoplayModeChange(option.mode)}
                        type="radio"
                        value={option.mode}
                      />
                      <span className="autoplay-option-copy">
                        <strong>{option.title}</strong>
                        <small>{option.description}</small>
                      </span>
                    </label>
                  ))}
                </fieldset>
                <p className="settings-note">
                  Chromium aplica esta política. Los sitios, permisos de iframes, códecs, red y
                  controles del usuario todavía pueden impedir una reproducción.
                </p>
                {autoplayNotice && (
                  <p className="autoplay-settings-notice" role="status">
                    {autoplayNotice}
                  </p>
                )}
              </section>
              <BrowserImportPanel onImported={onImportComplete} />
              <AppearanceSettingsPanel
                cinematicLightingRenderer={cinematicLightingRenderer}
                onCinematicLightingRendererChange={onCinematicLightingRendererChange}
                onChange={onAppearanceSettingsChange}
                settings={appearanceSettings}
              />
              <div className="settings-card">
                <div>
                  <strong>Buscador</strong>
                  <span>{searchEngineName}</span>
                </div>
                <div>
                  <strong>Página de inicio</strong>
                  <span>{homeUrl || 'Nueva pestaña'}</span>
                </div>
              </div>
            </div>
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
