import { ImagePlus, Layers3, Palette, Video } from 'lucide-react'
import { useRef } from 'react'
import type {
  HomeBackgroundFit,
  HomeBackgroundMedia,
  HomeBackgroundSelection,
  PresetBackgroundId
} from '../backgrounds/background-types'
import type { HomePresentationSettings, HomePresentationState } from '../../../../../preload/types'
import { homeWidgetRegistry } from '../widgets/widget-registry'
import BackgroundPreview from './BackgroundPreview'
import HomeDynamicWallpapersPanel from './HomeDynamicWallpapersPanel'
import HomePresentationsPanel from './HomePresentationsPanel'
import type { HomeDynamicWallpaperUpdate } from '../../../../../preload/types'

interface HomeCustomizationPanelProps {
  selection: HomeBackgroundSelection
  media: HomeBackgroundMedia[]
  fit: HomeBackgroundFit
  presentationState: HomePresentationState | null
  presentationBusy: boolean
  presentationError: string
  enabledWidgetIds: string[]
  error: string
  onSelectPreset: (id: PresetBackgroundId) => void
  onSelectMedia: (id: string) => void
  onSetFit: (fit: HomeBackgroundFit) => void
  onChoosePresentationFolder: () => void
  onRefreshPresentationFolder: () => void
  onSetPresentationSettings: (settings: HomePresentationSettings) => void
  onCreatePresentationCollection: (name: string, description: string) => void
  onUpdatePresentationCollection: (id: string, name: string, description: string) => void
  onDeletePresentationCollection: (id: string) => void
  onAddPresentationImages: (id: string) => void
  onRemovePresentationImage: (collectionId: string, imageId: string) => void
  onReorderPresentationImages: (collectionId: string, imageIds: string[]) => void
  onPresentationError: (message: string) => void
  onChooseDynamicWallpaperFiles: () => void
  onDropDynamicWallpapers: (files: File[]) => void
  onAddRemoteWallpaper: (url: string, name: string) => void
  onAddPresentationWallpaper: (source: 'folder' | 'collection', collectionId?: string) => void
  onSelectDynamicWallpaper: (id: string | null) => void
  onRemoveDynamicWallpaper: (id: string) => void
  onUpdateDynamicWallpaper: (id: string, updates: HomeDynamicWallpaperUpdate) => void
  onDynamicWallpaperAudioSettingsChange: (muted: boolean, volume: number) => void
  onAddMedia: (file: File) => void
  onRemoveMedia: (id: string) => void
  onToggleWidget: (id: string, enabled: boolean) => void
  onClearError: () => void
  onClose: () => void
}

const presets: { id: PresetBackgroundId; name: string; caption: string }[] = [
  { id: 'aurora', name: 'Aurora', caption: 'Luz en movimiento' },
  { id: 'nebula', name: 'Nebulosa', caption: 'Violeta y profundo' },
  { id: 'sunset', name: 'Atardecer', caption: 'Cálido y cinematográfico' },
  { id: 'ocean', name: 'Abismo', caption: 'Azul tranquilo' }
]

function HomeCustomizationPanel({
  selection,
  media,
  fit,
  presentationState,
  presentationBusy,
  presentationError,
  enabledWidgetIds,
  error,
  onSelectPreset,
  onSelectMedia,
  onSetFit,
  onChoosePresentationFolder,
  onRefreshPresentationFolder,
  onSetPresentationSettings,
  onCreatePresentationCollection,
  onUpdatePresentationCollection,
  onDeletePresentationCollection,
  onAddPresentationImages,
  onRemovePresentationImage,
  onReorderPresentationImages,
  onPresentationError,
  onChooseDynamicWallpaperFiles,
  onDropDynamicWallpapers,
  onAddRemoteWallpaper,
  onAddPresentationWallpaper,
  onSelectDynamicWallpaper,
  onRemoveDynamicWallpaper,
  onUpdateDynamicWallpaper,
  onDynamicWallpaperAudioSettingsChange,
  onAddMedia,
  onRemoveMedia,
  onToggleWidget,
  onClearError,
  onClose
}: HomeCustomizationPanelProps): React.JSX.Element {
  const imageInput = useRef<HTMLInputElement>(null)
  const videoInput = useRef<HTMLInputElement>(null)

  const chooseFile = (file: File | undefined): void => {
    if (!file) return
    onClearError()
    onAddMedia(file)
  }

  return (
    <>
      <button
        aria-label="Cerrar personalización"
        className="customize-dismiss"
        onClick={onClose}
        type="button"
      />
      <aside
        aria-labelledby="customize-title"
        aria-modal="true"
        className="customize-panel"
        role="dialog"
      >
        <header className="customize-header">
          <div className="customize-heading-icon">
            <Palette size={18} />
          </div>
          <div>
            <h2 id="customize-title">Tu espacio</h2>
            <p>Personaliza el ambiente de tu página principal.</p>
          </div>
          <button aria-label="Cerrar" className="customize-close" onClick={onClose} type="button">
            ×
          </button>
        </header>

        <section className="customize-section">
          <div className="customize-section-title">
            <Layers3 size={15} />
            <h3>Fondos animados</h3>
          </div>
          <div className="preset-grid">
            {presets.map((preset) => (
              <button
                aria-pressed={selection.kind === 'preset' && selection.id === preset.id}
                className={`preset-card preset-card-${preset.id}${selection.kind === 'preset' && selection.id === preset.id ? ' selected' : ''}`}
                key={preset.id}
                onClick={() => onSelectPreset(preset.id)}
                type="button"
              >
                <span className="preset-art">
                  <i />
                  <i />
                </span>
                <strong>{preset.name}</strong>
                <small>{preset.caption}</small>
              </button>
            ))}
          </div>
        </section>

        <section className="customize-section">
          <div className="customize-section-title">
            <ImagePlus size={15} />
            <h3>Tus fondos</h3>
          </div>
          <p className="customize-hint">
            Se guardan en este perfil. Imágenes hasta 25 MB; videos MP4/WebM hasta 150 MB.
          </p>
          <div
            aria-label="Modo de encuadre del fondo"
            className="background-fit-options"
            role="group"
          >
            <button
              aria-pressed={fit === 'cover'}
              className={fit === 'cover' ? 'selected' : ''}
              onClick={() => onSetFit('cover')}
              type="button"
            >
              Rellenar
              <small>Recorta centrado, sin deformar</small>
            </button>
            <button
              aria-pressed={fit === 'contain'}
              className={fit === 'contain' ? 'selected' : ''}
              onClick={() => onSetFit('contain')}
              type="button"
            >
              Mostrar completa
              <small>Sin recortar; puede dejar espacios</small>
            </button>
          </div>
          <div className="upload-actions">
            <button onClick={() => imageInput.current?.click()} type="button">
              <ImagePlus size={16} />
              Añadir imagen
            </button>
            <button onClick={() => videoInput.current?.click()} type="button">
              <Video size={16} />
              Añadir video
            </button>
            <input
              accept="image/jpeg,image/png,image/webp,image/avif"
              hidden
              onChange={(event) => {
                chooseFile(event.currentTarget.files?.[0])
                event.currentTarget.value = ''
              }}
              ref={imageInput}
              type="file"
            />
            <input
              accept="video/mp4,video/webm"
              hidden
              onChange={(event) => {
                chooseFile(event.currentTarget.files?.[0])
                event.currentTarget.value = ''
              }}
              ref={videoInput}
              type="file"
            />
          </div>
          {media.length ? (
            <div className="saved-background-list">
              {media.map((item) => (
                <BackgroundPreview
                  active={selection.kind === 'media' && selection.id === item.id}
                  key={item.id}
                  media={item}
                  onRemove={() => onRemoveMedia(item.id)}
                  onSelect={() => onSelectMedia(item.id)}
                />
              ))}
            </div>
          ) : (
            <p className="empty-backgrounds">Todavía no has añadido fondos propios.</p>
          )}
        </section>
        <HomePresentationsPanel
          busy={presentationBusy}
          error={presentationError}
          onAddImages={onAddPresentationImages}
          onChooseFolder={onChoosePresentationFolder}
          onCreateCollection={onCreatePresentationCollection}
          onDeleteCollection={onDeletePresentationCollection}
          onError={onPresentationError}
          onRefreshFolder={onRefreshPresentationFolder}
          onRemoveImage={onRemovePresentationImage}
          onReorderImages={onReorderPresentationImages}
          onSetSettings={onSetPresentationSettings}
          onUpdateCollection={onUpdatePresentationCollection}
          state={presentationState}
        />
        <HomeDynamicWallpapersPanel
          busy={presentationBusy}
          error={presentationError}
          onAddPresentation={onAddPresentationWallpaper}
          onAddUrl={onAddRemoteWallpaper}
          onChooseFiles={onChooseDynamicWallpaperFiles}
          onDropFiles={onDropDynamicWallpapers}
          onRemove={onRemoveDynamicWallpaper}
          onSelect={onSelectDynamicWallpaper}
          onUpdate={onUpdateDynamicWallpaper}
          onAudioSettingsChange={onDynamicWallpaperAudioSettingsChange}
          state={presentationState}
        />
        {homeWidgetRegistry.length > 0 && (
          <section className="customize-section">
            <div className="customize-section-title">
              <Layers3 size={15} />
              <h3>Widgets</h3>
            </div>
            <div className="widget-options">
              {homeWidgetRegistry.map((widget) => (
                <label className="widget-option" key={widget.id}>
                  <span>{widget.title}</span>
                  <input
                    checked={enabledWidgetIds.includes(widget.id)}
                    onChange={(event) => onToggleWidget(widget.id, event.currentTarget.checked)}
                    type="checkbox"
                  />
                </label>
              ))}
            </div>
          </section>
        )}
        {error && (
          <p className="customize-error" role="alert">
            {error}
          </p>
        )}
      </aside>
    </>
  )
}

export default HomeCustomizationPanel
