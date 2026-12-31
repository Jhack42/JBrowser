import { useEffect, useMemo, useState } from 'react'
import type {
  BrowserImportCategory,
  BrowserImportPreview,
  BrowserImportProgress,
  BrowserImportRequest,
  BrowserImportResult,
  BrowserProfile,
  BrowserSource,
  BrowserSourceId,
  BrowserSettingsAPI
} from '../../../../preload/types'

interface BrowserImportPanelProps {
  onImported: (result: BrowserImportResult) => Promise<void>
  api?: BrowserSettingsAPI
}

const categoryOptions: {
  id: BrowserImportCategory
  title: string
  description: string
  unavailable?: boolean
}[] = [
  { id: 'bookmarks', title: 'Marcadores', description: 'Enlaces y carpetas.' },
  { id: 'history', title: 'Historial', description: 'Páginas web visitadas recientemente.' },
  { id: 'search-engines', title: 'Motores de búsqueda', description: 'Motores compatibles y el predeterminado.' },
  { id: 'settings', title: 'Configuración compatible', description: 'La página de inicio HTTP/HTTPS.' },
  {
    id: 'autofill',
    title: 'Autocompletado',
    description:
      'Se guarda cifrado localmente; el navegador todavía no rellena formularios con estos datos.'
  },
  {
    id: 'passwords',
    title: 'Contraseñas',
    description: 'No disponible: aún no hay una bóveda compatible.',
    unavailable: true
  },
  {
    id: 'open-tabs',
    title: 'Pestañas abiertas',
    description: 'No disponible: Chrome usa un formato de sesión interno.',
    unavailable: true
  }
]

function BrowserImportPanel({ onImported, api }: BrowserImportPanelProps): React.JSX.Element {
  const importApi = api ?? window.browser
  const [sources, setSources] = useState<BrowserSource[]>([])
  const [browserId, setBrowserId] = useState<BrowserSourceId | ''>('')
  const [profiles, setProfiles] = useState<BrowserProfile[]>([])
  const [profileId, setProfileId] = useState('')
  const [categories, setCategories] = useState<BrowserImportCategory[]>([
    'bookmarks',
    'history',
    'search-engines',
    'settings',
    'autofill'
  ])
  const [preview, setPreview] = useState<BrowserImportPreview | null>(null)
  const [result, setResult] = useState<BrowserImportResult | null>(null)
  const [progress, setProgress] = useState<BrowserImportProgress | null>(null)
  const [loadingSources, setLoadingSources] = useState(true)
  const [loadingProfiles, setLoadingProfiles] = useState(false)
  const [working, setWorking] = useState(false)
  const [error, setError] = useState('')

  const selectedRequest = useMemo<BrowserImportRequest | null>(
    () =>
      browserId && profileId
        ? { browserId, profileId, categories }
        : null,
    [browserId, categories, profileId]
  )

  useEffect(() => {
    let active = true
    void importApi
      .detectImportSources()
      .then((detected) => {
        if (!active) return
        setSources(detected)
        setBrowserId(detected[0]?.id ?? '')
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'No se detectaron navegadores.')
      })
      .finally(() => {
        if (active) setLoadingSources(false)
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!browserId) {
      setProfiles([])
      setProfileId('')
      return
    }
    let active = true
    setLoadingProfiles(true)
    setProfiles([])
    setProfileId('')
    setPreview(null)
    setResult(null)
    void importApi
      .getImportProfiles(browserId)
      .then((detected) => {
        if (!active) return
        setProfiles(detected)
        setProfileId(detected[0]?.id ?? '')
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'No se pudieron leer los perfiles.')
      })
      .finally(() => {
        if (active) setLoadingProfiles(false)
      })
    return () => {
      active = false
    }
  }, [browserId])

  useEffect(() => importApi.onBrowserImportProgress(setProgress), [importApi])

  const toggleCategory = (category: BrowserImportCategory): void => {
    setCategories((current) =>
      current.includes(category)
        ? current.filter((item) => item !== category)
        : [...current, category]
    )
    setPreview(null)
    setResult(null)
  }

  const refreshSources = async (): Promise<void> => {
    setLoadingSources(true)
    setError('')
    try {
      const detected = await importApi.detectImportSources()
      setSources(detected)
      if (!detected.some((source) => source.id === browserId)) {
        setBrowserId(detected[0]?.id ?? '')
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se detectaron navegadores.')
    } finally {
      setLoadingSources(false)
    }
  }

  const requestPreview = async (): Promise<void> => {
    if (!selectedRequest) return
    setWorking(true)
    setError('')
    setResult(null)
    try {
      setPreview(await importApi.previewBrowserImport(selectedRequest))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo crear la vista previa.')
    } finally {
      setWorking(false)
    }
  }

  const confirmImport = async (): Promise<void> => {
    if (!selectedRequest) return
    setWorking(true)
    setError('')
    setResult(null)
    setProgress({ completed: 0, total: categories.length, message: 'Preparando importación…' })
    try {
      const imported = await importApi.importBrowserData(selectedRequest)
      await onImported(imported)
      setResult(imported)
      setPreview(null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudieron importar los datos.')
    } finally {
      setWorking(false)
      setProgress(null)
    }
  }

  const canImport = Boolean(
    preview?.categories.some((item) => categories.includes(item.category) && item.available)
  )

  return (
    <section className="browser-import-card">
      <div className="browser-import-heading">
        <div>
          <h2>Importar datos del navegador</h2>
          <p>Selecciona un perfil y revisa los datos antes de importarlos.</p>
        </div>
        <button disabled={loadingSources || working} onClick={() => void refreshSources()} type="button">
          Detectar de nuevo
        </button>
      </div>

      <div className="browser-import-selectors">
        <label>
          Navegador
          <select
            disabled={loadingSources || working || sources.length === 0}
            onChange={(event) => {
              setBrowserId(event.target.value as BrowserSourceId)
              setError('')
            }}
            value={browserId}
          >
            {sources.map((source) => (
              <option key={source.id} value={source.id}>
                {source.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Perfil
          <select
            disabled={loadingProfiles || working || profiles.length === 0}
            onChange={(event) => {
              setProfileId(event.target.value)
              setPreview(null)
              setResult(null)
            }}
            value={profileId}
          >
            {profiles.map((profile) => (
              <option key={profile.id} value={profile.id}>
                {profile.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <fieldset className="browser-import-categories">
        <legend>Datos que quieres importar</legend>
        {categoryOptions.map((option) => (
          <label
            className={`browser-import-category${option.unavailable ? ' unavailable' : ''}`}
            key={option.id}
          >
            <input
              checked={categories.includes(option.id)}
              disabled={option.unavailable || working}
              onChange={() => toggleCategory(option.id)}
              type="checkbox"
            />
            <span>
              <strong>{option.title}</strong>
              <small>{option.description}</small>
            </span>
          </label>
        ))}
      </fieldset>

      {preview && (
        <div className="browser-import-preview">
          <strong>
            Vista previa · {preview.browserName} · {preview.profileName}
          </strong>
          {preview.categories.map((item) => (
            <div className="browser-import-preview-row" key={item.category}>
              <span>
                <b>{categoryOptions.find((option) => option.id === item.category)?.title}</b>
                <small>{item.message}</small>
                {item.examples.length > 0 && <small>{item.examples.join(' · ')}</small>}
              </span>
              <strong>{item.available ? item.count : '—'}</strong>
            </div>
          ))}
          {preview.warnings.map((warning) => (
            <p className="browser-import-warning" key={warning}>
              {warning}
            </p>
          ))}
        </div>
      )}

      {progress && (
        <div aria-live="polite" className="browser-import-progress">
          <span>
            {progress.message} ({progress.completed}/{progress.total})
          </span>
          <progress max={progress.total || 1} value={progress.completed} />
        </div>
      )}

      {result && (
        <div className="browser-import-result" role="status">
          <strong>
            Importación de {result.browserName} · {result.profileName} completada
          </strong>
          <span>
            {result.bookmarks.length} marcadores · {result.history.length} páginas de historial
            {' · '}{result.searchEngines.length} motores · {result.autofillCount} datos de autocompletado
            {result.homeUrl || result.homeUrlIsNewTab ? ' · página de inicio' : ''}
          </span>
          {result.warnings.map((warning) => (
            <small className="browser-import-warning" key={warning}>
              {warning}
            </small>
          ))}
        </div>
      )}

      {error && (
        <p className="browser-import-error" role="alert">
          {error}
        </p>
      )}
      {!loadingSources && sources.length === 0 && (
        <p className="browser-import-empty">
          No se encontraron perfiles de Google Chrome o Chromium en este equipo.
        </p>
      )}
      {browserId && !loadingProfiles && profiles.length === 0 && sources.length > 0 && (
        <p className="browser-import-empty">No se encontraron perfiles para este navegador.</p>
      )}

      <div className="browser-import-actions">
        <button
          disabled={!selectedRequest || categories.length === 0 || working || loadingSources || loadingProfiles}
          onClick={() => void requestPreview()}
          type="button"
        >
          Vista previa
        </button>
        <button
          className="primary"
          disabled={!selectedRequest || !canImport || working}
          onClick={() => void confirmImport()}
          type="button"
        >
          Importar selección
        </button>
      </div>
    </section>
  )
}

export default BrowserImportPanel
