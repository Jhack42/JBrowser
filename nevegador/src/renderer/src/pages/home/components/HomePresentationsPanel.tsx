import {
  ArrowDown,
  ArrowUp,
  FolderOpen,
  Images,
  Pencil,
  Plus,
  RefreshCw,
  Trash2
} from 'lucide-react'
import { useState } from 'react'
import type {
  HomePresentationCollection,
  HomePresentationSettings,
  HomePresentationState
} from '../../../../../preload/types'
import PresentationThumbnail from './PresentationThumbnail'

interface HomePresentationsPanelProps {
  state: HomePresentationState | null
  busy: boolean
  error: string
  onChooseFolder: () => void
  onRefreshFolder: () => void
  onSetSettings: (settings: HomePresentationSettings) => void
  onCreateCollection: (name: string, description: string) => void
  onUpdateCollection: (id: string, name: string, description: string) => void
  onDeleteCollection: (id: string) => void
  onAddImages: (id: string) => void
  onRemoveImage: (collectionId: string, imageId: string) => void
  onReorderImages: (collectionId: string, imageIds: string[]) => void
  onError: (message: string) => void
}

const intervals = [
  { value: 5, label: '5 segundos' },
  { value: 10, label: '10 segundos' },
  { value: 30, label: '30 segundos' },
  { value: 60, label: '1 minuto' },
  { value: 300, label: '5 minutos' },
  { value: 600, label: '10 minutos' }
] as const

function HomePresentationsPanel({
  state,
  busy,
  error,
  onChooseFolder,
  onRefreshFolder,
  onSetSettings,
  onCreateCollection,
  onUpdateCollection,
  onDeleteCollection,
  onAddImages,
  onRemoveImage,
  onReorderImages,
  onError
}: HomePresentationsPanelProps): React.JSX.Element {
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editingName, setEditingName] = useState('')
  const [editingDescription, setEditingDescription] = useState('')
  const [dimDraft, setDimDraft] = useState<number | null>(null)
  const settings = state?.settings

  const updateSettings = (patch: Partial<HomePresentationSettings>): void => {
    if (settings) onSetSettings({ ...settings, ...patch })
  }

  const beginEditing = (collection: HomePresentationCollection): void => {
    setEditingId(collection.id)
    setEditingName(collection.name)
    setEditingDescription(collection.description)
  }

  return (
    <section className="customize-section presentations-section">
      <div className="customize-section-title">
        <Images size={15} />
        <h3>Presentaciones</h3>
      </div>
      <p className="customize-hint">
        Usa una carpeta local o crea colecciones privadas guardadas en este dispositivo.
      </p>
      <div
        aria-label="Origen de la presentación"
        className="presentation-source-options"
        role="group"
      >
        <button
          aria-pressed={settings?.source === 'folder'}
          className={settings?.source === 'folder' ? 'selected' : ''}
          disabled={busy}
          onClick={() =>
            state?.folderName ? updateSettings({ source: 'folder' }) : onChooseFolder()
          }
          type="button"
        >
          <FolderOpen size={15} />
          Carpeta local
        </button>
        <button
          aria-pressed={settings?.source === 'collection'}
          className={settings?.source === 'collection' ? 'selected' : ''}
          disabled={busy || !state?.collections.length}
          onClick={() => {
            const first = state?.collections[0]
            if (first) updateSettings({ source: 'collection', collectionId: first.id })
          }}
          type="button"
        >
          <Images size={15} />
          Mis colecciones
        </button>
        <button
          aria-pressed={settings?.source === 'none'}
          className="presentation-disable"
          disabled={busy || settings?.source === 'none'}
          onClick={() => updateSettings({ source: 'none', collectionId: null })}
          type="button"
        >
          Volver al fondo anterior
        </button>
      </div>

      {state?.settings.source === 'folder' && (
        <div className="presentation-folder">
          <div className="presentation-folder-info">
            <FolderOpen size={16} />
            <span title={state.folderName ?? ''}>
              {state.folderName ?? 'Sin carpeta seleccionada'}
            </span>
          </div>
          <div className="upload-actions">
            <button disabled={busy} onClick={onChooseFolder} type="button">
              <FolderOpen size={15} />
              Cambiar carpeta
            </button>
            <button disabled={busy || !state.folderName} onClick={onRefreshFolder} type="button">
              <RefreshCw size={14} />
              Actualizar
            </button>
          </div>
          <p className="customize-hint">
            {state.folderImages.length} imágenes encontradas
            {state.folderImages.length === 10_000 ? ' (límite de listado)' : ''}.
          </p>
          {state.folderError && <p className="presentation-inline-error">{state.folderError}</p>}
        </div>
      )}

      <div className="presentation-collection-create">
        <input
          aria-label="Nombre de la nueva colección"
          maxLength={100}
          onChange={(event) => setName(event.currentTarget.value)}
          placeholder="Nombre de la colección"
          value={name}
        />
        <textarea
          aria-label="Descripción de la nueva colección"
          maxLength={500}
          onChange={(event) => setDescription(event.currentTarget.value)}
          placeholder="Descripción (opcional)"
          rows={2}
          value={description}
        />
        <button
          disabled={busy || !name.trim()}
          onClick={() => {
            onCreateCollection(name, description)
            setName('')
            setDescription('')
          }}
          type="button"
        >
          <Plus size={15} />
          Crear colección
        </button>
      </div>

      {state?.collections.map((collection) => {
        const selected =
          state.settings.source === 'collection' && state.settings.collectionId === collection.id
        const editing = editingId === collection.id
        return (
          <article
            className={`presentation-collection${selected ? ' selected' : ''}`}
            key={collection.id}
          >
            {editing ? (
              <div className="presentation-edit-form">
                <input
                  aria-label="Nombre de la colección"
                  maxLength={100}
                  onChange={(event) => setEditingName(event.currentTarget.value)}
                  value={editingName}
                />
                <textarea
                  aria-label="Descripción de la colección"
                  maxLength={500}
                  onChange={(event) => setEditingDescription(event.currentTarget.value)}
                  rows={2}
                  value={editingDescription}
                />
                <div className="presentation-inline-actions">
                  <button
                    disabled={busy || !editingName.trim()}
                    onClick={() => {
                      onUpdateCollection(collection.id, editingName, editingDescription)
                      setEditingId(null)
                    }}
                    type="button"
                  >
                    Guardar
                  </button>
                  <button onClick={() => setEditingId(null)} type="button">
                    Cancelar
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="presentation-collection-heading">
                  <button
                    aria-pressed={selected}
                    className="presentation-collection-select"
                    disabled={busy}
                    onClick={() =>
                      updateSettings({ source: 'collection', collectionId: collection.id })
                    }
                    type="button"
                  >
                    <strong>{collection.name}</strong>
                    <small>{collection.description || 'Sin descripción'}</small>
                  </button>
                  <button
                    aria-label={`Editar ${collection.name}`}
                    className="presentation-icon-button"
                    disabled={busy}
                    onClick={() => beginEditing(collection)}
                    type="button"
                  >
                    <Pencil size={14} />
                  </button>
                  <button
                    aria-label={`Eliminar ${collection.name}`}
                    className="presentation-icon-button danger"
                    disabled={busy}
                    onClick={() => {
                      if (
                        window.confirm(
                          `¿Eliminar la colección "${collection.name}" y todas sus imágenes?`
                        )
                      ) {
                        onDeleteCollection(collection.id)
                      }
                    }}
                    type="button"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
                <div className="presentation-collection-actions">
                  <span>{collection.images.length} imágenes</span>
                  <button
                    disabled={busy || collection.images.length >= 500}
                    onClick={() => onAddImages(collection.id)}
                    type="button"
                  >
                    <Plus size={14} />
                    Añadir imágenes
                  </button>
                </div>
                {collection.images.length > 0 && (
                  <div className="presentation-image-grid">
                    {collection.images.map((image, index) => (
                      <div className="presentation-image-card" key={image.id}>
                        <PresentationThumbnail
                          alt={image.name}
                          collectionId={collection.id}
                          imageId={image.id}
                          onError={onError}
                          source="collection"
                        />
                        <span title={image.name}>{image.name}</span>
                        <div>
                          <button
                            aria-label={`Mover ${image.name} arriba`}
                            disabled={busy || index === 0}
                            onClick={() => {
                              const ids = collection.images.map((item) => item.id)
                              ;[ids[index - 1], ids[index]] = [ids[index], ids[index - 1]]
                              onReorderImages(collection.id, ids)
                            }}
                            type="button"
                          >
                            <ArrowUp size={13} />
                          </button>
                          <button
                            aria-label={`Mover ${image.name} abajo`}
                            disabled={busy || index === collection.images.length - 1}
                            onClick={() => {
                              const ids = collection.images.map((item) => item.id)
                              ;[ids[index + 1], ids[index]] = [ids[index], ids[index + 1]]
                              onReorderImages(collection.id, ids)
                            }}
                            type="button"
                          >
                            <ArrowDown size={13} />
                          </button>
                          <button
                            aria-label={`Quitar ${image.name}`}
                            disabled={busy}
                            onClick={() => onRemoveImage(collection.id, image.id)}
                            type="button"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </article>
        )
      })}

      {state && (state.settings.source === 'folder' || state.settings.source === 'collection') && (
        <div className="presentation-settings">
          <label>
            Cambio de imagen
            <select
              disabled={busy}
              onChange={(event) =>
                updateSettings({
                  intervalSeconds: Number(
                    event.currentTarget.value
                  ) as HomePresentationSettings['intervalSeconds']
                })
              }
              value={state.settings.intervalSeconds}
            >
              {intervals.map((interval) => (
                <option key={interval.value} value={interval.value}>
                  {interval.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Orden
            <select
              disabled={busy}
              onChange={(event) =>
                updateSettings({
                  order: event.currentTarget.value as HomePresentationSettings['order']
                })
              }
              value={state.settings.order}
            >
              <option value="sequential">Secuencial</option>
              <option value="random">Aleatorio</option>
            </select>
          </label>
          <label>
            Transición
            <select
              disabled={busy}
              onChange={(event) =>
                updateSettings({
                  transition: event.currentTarget.value as HomePresentationSettings['transition']
                })
              }
              value={state.settings.transition}
            >
              <option value="fade">Fundido</option>
              <option value="ken-burns">Fundido + zoom lento</option>
            </select>
          </label>
          <label>
            Ajuste de imagen
            <select
              disabled={busy}
              onChange={(event) =>
                updateSettings({
                  fit: event.currentTarget.value as HomePresentationSettings['fit']
                })
              }
              value={state.settings.fit}
            >
              <option value="cover">Rellenar (recorta centrado)</option>
              <option value="contain">Mostrar completa</option>
            </select>
          </label>
          <label className="presentation-dim-control">
            Oscurecimiento: {dimDraft ?? state.settings.dim}%
            <input
              disabled={busy}
              max={80}
              min={0}
              onBlur={() => {
                if (dimDraft !== null) {
                  updateSettings({ dim: dimDraft })
                  setDimDraft(null)
                }
              }}
              onChange={(event) => setDimDraft(Number(event.currentTarget.value))}
              onKeyUp={() => {
                if (dimDraft !== null) {
                  updateSettings({ dim: dimDraft })
                  setDimDraft(null)
                }
              }}
              onPointerUp={() => {
                if (dimDraft !== null) {
                  updateSettings({ dim: dimDraft })
                  setDimDraft(null)
                }
              }}
              type="range"
              value={dimDraft ?? state.settings.dim}
            />
          </label>
          <label className="presentation-autoplay">
            <input
              checked={state.settings.autoplay}
              disabled={busy}
              onChange={(event) => updateSettings({ autoplay: event.currentTarget.checked })}
              type="checkbox"
            />
            Reproducción automática
          </label>
        </div>
      )}

      {state && state.settings.source === 'none' && state.collections.length === 0 && (
        <p className="empty-backgrounds">
          Crea una colección o selecciona una carpeta para empezar.
        </p>
      )}
      {error && (
        <p className="customize-error" role="alert">
          {error}
        </p>
      )}
    </section>
  )
}

export default HomePresentationsPanel
