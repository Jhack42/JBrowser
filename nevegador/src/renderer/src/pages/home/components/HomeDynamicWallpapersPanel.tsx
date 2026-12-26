import { Film, Globe2, Images, Link2, Music2, Pause, Play, Trash2, Upload } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type {
  HomeDynamicWallpaper,
  HomeDynamicWallpaperSettings,
  HomeDynamicWallpaperUpdate,
  HomePresentationState
} from '../../../../../preload/types'

interface HomeDynamicWallpapersPanelProps {
  state: HomePresentationState | null
  busy: boolean
  error: string
  onChooseFiles: () => void
  onDropFiles: (files: File[]) => void
  onAddUrl: (url: string, name: string) => void
  onAddPresentation: (source: 'folder' | 'collection', collectionId?: string) => void
  onSelect: (id: string | null) => void
  onRemove: (id: string) => void
  onUpdate: (id: string, updates: HomeDynamicWallpaperUpdate) => void
  onAudioSettingsChange: (muted: boolean, volume: number) => void
}

function getYouTubeId(rawUrl: string): string | null {
  try {
    const url = new URL(rawUrl)
    const host = url.hostname.toLowerCase().replace(/^www\./, '')
    let id = ''
    if (host === 'youtu.be') id = url.pathname.split('/').filter(Boolean)[0] ?? ''
    else if (host === 'youtube.com' || host === 'm.youtube.com') {
      const path = url.pathname.split('/').filter(Boolean)
      if (url.pathname === '/watch') id = url.searchParams.get('v') ?? ''
      else if (['shorts', 'embed', 'live'].includes(path[0] ?? '')) id = path[1] ?? ''
    }
    return /^[\w-]{11}$/.test(id) ? id : null
  } catch {
    return null
  }
}

function WallpaperThumbnail({ wallpaper }: { wallpaper: HomeDynamicWallpaper }): React.JSX.Element {
  const ref = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(false)
  const [src, setSrc] = useState('')

  useEffect(() => {
    const element = ref.current
    if (!element) return
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), {
      rootMargin: '100px'
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!visible || wallpaper.kind !== 'image') return
    let active = true
    let objectUrl = ''
    void window.browserHome
      .getDynamicWallpaperAsset(wallpaper.id, true)
      .then((asset) => {
        if (!active) return
        objectUrl = URL.createObjectURL(
          new Blob([Uint8Array.from(asset.bytes)], { type: asset.mimeType })
        )
        setSrc(objectUrl)
      })
      .catch(() => {
        if (active) setSrc('')
      })
    return () => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [visible, wallpaper.id, wallpaper.kind])

  return (
    <div className="dynamic-wallpaper-thumbnail" ref={ref}>
      {visible && src ? (
        <img alt="" loading="lazy" src={src} />
      ) : wallpaper.kind === 'video' || wallpaper.kind === 'youtube' ? (
        <Film size={23} />
      ) : wallpaper.kind === 'web' ? (
        <Globe2 size={23} />
      ) : (
        <Images size={23} />
      )}
      <span>{wallpaper.kind}</span>
    </div>
  )
}

function HomeDynamicWallpapersPanel({
  state,
  busy,
  error,
  onChooseFiles,
  onDropFiles,
  onAddUrl,
  onAddPresentation,
  onSelect,
  onRemove,
  onUpdate,
  onAudioSettingsChange
}: HomeDynamicWallpapersPanelProps): React.JSX.Element {
  const [url, setUrl] = useState('')
  const [urlName, setUrlName] = useState('')
  const [dragging, setDragging] = useState(false)
  const [drafts, setDrafts] = useState<{
    id: string
    name: string
    description: string
  } | null>(null)
  const selected = state?.wallpapers.find((item) => item.id === state.activeWallpaperId)
  const nameDraft = selected ? (drafts?.id === selected.id ? drafts.name : selected.name) : ''
  const descriptionDraft = selected
    ? drafts?.id === selected.id
      ? drafts.description
      : selected.description
    : ''
  const videoId = getYouTubeId(url)
  const isHttpUrl = (() => {
    try {
      return ['http:', 'https:'].includes(new URL(url).protocol)
    } catch {
      return false
    }
  })()

  const updateSettings = (patch: Partial<HomeDynamicWallpaperSettings>): void => {
    if (!selected) return
    const settings = { ...selected.settings, ...patch }
    if (typeof patch.volume === 'number' && patch.volume > 0) settings.muted = false
    if (patch.muted === false && settings.volume === 0) settings.volume = 50
    if (selected.kind === 'youtube' && ('muted' in patch || 'volume' in patch)) {
      onAudioSettingsChange(settings.muted, settings.volume)
    }
    onUpdate(selected.id, { settings })
  }

  const handleDrop = (event: React.DragEvent<HTMLDivElement>): void => {
    event.preventDefault()
    setDragging(false)
    const files = Array.from(event.dataTransfer.files)
    if (files.length > 0) onDropFiles(files)
  }

  return (
    <section className="customize-section dynamic-wallpapers-section">
      <div className="customize-section-title">
        <Film size={15} />
        <h3>Fondos dinámicos</h3>
      </div>
      <p className="customize-hint">
        Imágenes, videos locales, videos de YouTube y páginas web como fondo.
      </p>

      <div
        className={`wallpaper-dropzone${dragging ? ' dragging' : ''}`}
        onDragEnter={(event) => {
          event.preventDefault()
          setDragging(true)
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
            setDragging(false)
          }
        }}
        onDragOver={(event) => event.preventDefault()}
        onDrop={handleDrop}
        role="region"
      >
        <Upload size={19} />
        <span>Arrastra aquí imágenes o videos</span>
        <button disabled={busy} onClick={onChooseFiles} type="button">
          Seleccionar archivos
        </button>
      </div>

      <div className="wallpaper-url-form">
        <label htmlFor="dynamic-wallpaper-url">URL de YouTube o página web</label>
        <input
          autoComplete="url"
          id="dynamic-wallpaper-url"
          onChange={(event) => setUrl(event.currentTarget.value)}
          placeholder="https://youtube.com/watch?v=..."
          value={url}
        />
        {url.trim() && isHttpUrl && (
          <div className="wallpaper-url-preview">
            {videoId ? (
              <iframe
                allow="autoplay; encrypted-media; picture-in-picture"
                referrerPolicy="strict-origin-when-cross-origin"
                sandbox="allow-scripts allow-presentation"
                src={`https://www.youtube-nocookie.com/embed/${videoId}?autoplay=0&mute=1&controls=0&modestbranding=1&playsinline=1`}
                title="Vista previa del video de YouTube"
              />
            ) : (
              <div>
                <Globe2 size={18} />
                <span>Se agregará como página web aislada</span>
              </div>
            )}
          </div>
        )}
        {url.trim() && !isHttpUrl && (
          <p className="presentation-inline-error">La URL debe comenzar con http:// o https://</p>
        )}
        <input
          aria-label="Nombre del fondo web o YouTube"
          maxLength={100}
          onChange={(event) => setUrlName(event.currentTarget.value)}
          placeholder="Nombre (opcional)"
          value={urlName}
        />
        <button
          disabled={busy || !isHttpUrl}
          onClick={() => {
            onAddUrl(url, urlName)
            setUrl('')
            setUrlName('')
          }}
          type="button"
        >
          <Link2 size={15} />
          Agregar URL
        </button>
      </div>

      {state && (state.folderName || state.collections.length > 0) && (
        <div className="wallpaper-presentation-actions">
          {state.folderName && (
            <button
              disabled={busy || state.folderImages.length === 0}
              onClick={() => onAddPresentation('folder')}
              type="button"
            >
              <Images size={14} />
              Crear presentación de carpeta
            </button>
          )}
          {state.collections
            .filter((collection) => collection.images.length > 0)
            .map((collection) => (
              <button
                disabled={busy}
                key={collection.id}
                onClick={() => onAddPresentation('collection', collection.id)}
                type="button"
              >
                <Images size={14} />
                Presentación: {collection.name}
              </button>
            ))}
        </div>
      )}

      <div className="dynamic-wallpaper-library">
        {state?.wallpapers.map((wallpaper) => {
          const active = wallpaper.id === state.activeWallpaperId
          return (
            <article
              className={`dynamic-wallpaper-card${active ? ' active' : ''}`}
              key={wallpaper.id}
            >
              <button
                aria-pressed={active}
                className="dynamic-wallpaper-select"
                disabled={busy}
                onClick={() => onSelect(wallpaper.id)}
                type="button"
              >
                <WallpaperThumbnail wallpaper={wallpaper} />
                <span className="dynamic-wallpaper-info">
                  <strong>{wallpaper.name}</strong>
                  <small>{wallpaper.description || wallpaper.url || 'Fondo local'}</small>
                </span>
              </button>
              <button
                aria-label={`Eliminar ${wallpaper.name}`}
                className="presentation-icon-button danger"
                disabled={busy}
                onClick={() => {
                  if (window.confirm(`¿Eliminar el fondo "${wallpaper.name}"?`)) {
                    onRemove(wallpaper.id)
                  }
                }}
                type="button"
              >
                <Trash2 size={14} />
              </button>
            </article>
          )
        })}
      </div>

      {selected && (
        <div className="presentation-settings dynamic-wallpaper-settings">
          <label>
            Nombre
            <input
              maxLength={100}
              onBlur={() => {
                if (nameDraft.trim() && nameDraft !== selected.name) {
                  onUpdate(selected.id, { name: nameDraft })
                }
              }}
              onChange={(event) =>
                selected &&
                setDrafts({
                  id: selected.id,
                  name: event.currentTarget.value,
                  description: descriptionDraft
                })
              }
              value={nameDraft}
            />
          </label>
          <label>
            Descripción
            <input
              maxLength={500}
              onBlur={() => {
                if (descriptionDraft !== selected.description) {
                  onUpdate(selected.id, { description: descriptionDraft })
                }
              }}
              onChange={(event) =>
                selected &&
                setDrafts({
                  id: selected.id,
                  name: nameDraft,
                  description: event.currentTarget.value
                })
              }
              value={descriptionDraft}
            />
          </label>
          {(selected.kind === 'video' || selected.kind === 'youtube') && (
            <>
              <label>
                Volumen: {selected.settings.volume}%
                <input
                  max={100}
                  min={0}
                  onChange={(event) =>
                    updateSettings({ volume: Number(event.currentTarget.value) })
                  }
                  type="range"
                  value={selected.settings.volume}
                />
              </label>
              <label className="presentation-autoplay">
                <input
                  checked={selected.settings.muted}
                  onChange={(event) => updateSettings({ muted: event.currentTarget.checked })}
                  type="checkbox"
                />
                Silenciar
              </label>
              <label className="presentation-autoplay">
                <input
                  checked={selected.settings.loop}
                  onChange={(event) => updateSettings({ loop: event.currentTarget.checked })}
                  type="checkbox"
                />
                Repetir
              </label>
              <label>
                Velocidad
                <select
                  onChange={(event) =>
                    updateSettings({
                      speed: Number(
                        event.currentTarget.value
                      ) as HomeDynamicWallpaperSettings['speed']
                    })
                  }
                  value={selected.settings.speed}
                >
                  {[0.5, 0.75, 1, 1.25, 1.5, 2].map((speed) => (
                    <option key={speed} value={speed}>
                      {speed}x
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
          {(selected.kind === 'video' || selected.kind === 'youtube') && (
            <>
              <label>
                Al cambiar entre pestañas de inicio
                <select
                  onChange={(event) =>
                    updateSettings({
                      tabPlaybackMode: event.currentTarget
                        .value as HomeDynamicWallpaperSettings['tabPlaybackMode']
                    })
                  }
                  value={selected.settings.tabPlaybackMode}
                >
                  <option value="resume">Pausar y continuar desde donde quedó</option>
                  <option value="restart">Reiniciar al volver a la pestaña</option>
                  <option value="synchronize">
                    {selected.kind === 'youtube'
                      ? 'Mantener el mismo video como fondo'
                      : 'Sincronizar video y posición entre pestañas'}
                  </option>
                </select>
              </label>
              <label>
                Al activar una pestaña que no es de inicio
                <select
                  onChange={(event) =>
                    updateSettings({
                      nonHomePlayback: event.currentTarget
                        .value as HomeDynamicWallpaperSettings['nonHomePlayback']
                    })
                  }
                  value={selected.settings.nonHomePlayback}
                >
                  <option value="continue-audio">Continuar con sonido</option>
                  <option value="mute-continue">Silenciar, pero continuar el video</option>
                  <option value="mute-pause">Silenciar y pausar el video</option>
                </select>
              </label>
            </>
          )}
          {selected.kind === 'presentation' && (
            <>
              <label>
                Intervalo
                <select
                  onChange={(event) =>
                    updateSettings({
                      intervalSeconds: Number(
                        event.currentTarget.value
                      ) as HomeDynamicWallpaperSettings['intervalSeconds']
                    })
                  }
                  value={selected.settings.intervalSeconds}
                >
                  <option value={5}>5 segundos</option>
                  <option value={10}>10 segundos</option>
                  <option value={30}>30 segundos</option>
                  <option value={60}>1 minuto</option>
                  <option value={300}>5 minutos</option>
                  <option value={600}>10 minutos</option>
                </select>
              </label>
              <label>
                Orden
                <select
                  onChange={(event) =>
                    updateSettings({
                      order: event.currentTarget.value as HomeDynamicWallpaperSettings['order']
                    })
                  }
                  value={selected.settings.order}
                >
                  <option value="sequential">Secuencial</option>
                  <option value="random">Aleatorio</option>
                </select>
              </label>
            </>
          )}
          <label>
            Ajuste
            <select
              onChange={(event) =>
                updateSettings({
                  fit: event.currentTarget.value as HomeDynamicWallpaperSettings['fit']
                })
              }
              value={selected.settings.fit}
            >
              <option value="cover">Rellenar</option>
              <option value="contain">Mostrar completa</option>
            </select>
          </label>
          <label>
            Oscurecimiento: {selected.settings.dim}%
            <input
              max={80}
              min={0}
              onChange={(event) => updateSettings({ dim: Number(event.currentTarget.value) })}
              onPointerUp={(event) => updateSettings({ dim: Number(event.currentTarget.value) })}
              type="range"
              value={selected.settings.dim}
            />
          </label>
          <label>
            Desenfoque: {selected.settings.blur}px
            <input
              max={20}
              min={0}
              onChange={(event) => updateSettings({ blur: Number(event.currentTarget.value) })}
              onPointerUp={(event) => updateSettings({ blur: Number(event.currentTarget.value) })}
              type="range"
              value={selected.settings.blur}
            />
          </label>
          <label className="presentation-autoplay">
            <input
              checked={selected.settings.autoplay}
              onChange={(event) => updateSettings({ autoplay: event.currentTarget.checked })}
              type="checkbox"
            />
            Reproducción automática
          </label>
          {selected.kind === 'web' && (
            <label className="presentation-autoplay">
              <input
                checked={selected.settings.interactive}
                onChange={(event) => updateSettings({ interactive: event.currentTarget.checked })}
                type="checkbox"
              />
              Permitir interacción con la página
            </label>
          )}
          <label className="presentation-autoplay">
            <input
              checked={selected.settings.pauseWhenMinimized}
              onChange={(event) =>
                updateSettings({ pauseWhenMinimized: event.currentTarget.checked })
              }
              type="checkbox"
            />
            Pausar al minimizar
          </label>
          {selected.kind !== 'video' && selected.kind !== 'youtube' && (
            <label className="presentation-autoplay">
              <input
                checked={selected.settings.pauseWhenInactive}
                onChange={(event) =>
                  updateSettings({ pauseWhenInactive: event.currentTarget.checked })
                }
                type="checkbox"
              />
              Pausar al cambiar de pestaña
            </label>
          )}
          <label className="presentation-autoplay">
            <input
              checked={selected.settings.transition === 'ken-burns'}
              onChange={(event) =>
                updateSettings({ transition: event.currentTarget.checked ? 'ken-burns' : 'fade' })
              }
              type="checkbox"
            />
            Zoom lento
          </label>
          <div className="presentation-inline-actions">
            <button
              disabled={busy}
              onClick={() => updateSettings({ autoplay: !selected.settings.autoplay })}
              type="button"
            >
              {selected.settings.autoplay ? <Pause size={14} /> : <Play size={14} />}
              {selected.settings.autoplay ? 'Pausar' : 'Reanudar'}
            </button>
            {selected.kind === 'video' && (
              <span className="wallpaper-volume-hint">
                <Music2 size={13} /> El video local se sirve sin cargarlo completo en memoria.
              </span>
            )}
          </div>
        </div>
      )}
      {error && (
        <p className="customize-error" role="alert">
          {error}
        </p>
      )}
    </section>
  )
}

export default HomeDynamicWallpapersPanel
