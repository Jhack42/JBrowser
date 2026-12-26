import { useCallback, useEffect, useRef, useState } from 'react'
import { AlertCircle, Download, FolderOpen, Puzzle, ShieldCheck, Trash2 } from 'lucide-react'
import type {
  BrowserExtensionInfo,
  BrowserExtensionState,
  ExtensionInstallProgress,
  StagedBrowserExtension
} from '../../../../preload/types'
import { isChromeWebStoreDetail } from './extension-utils'

interface ExtensionManagerPanelProps {
  currentUrl: string
  storeInstallRequest: number
}

function sourceLabel(source: BrowserExtensionInfo['source']): string {
  if (source === 'chrome-web-store') return 'Chrome Web Store'
  if (source === 'local-crx') return 'Paquete CRX3 local'
  return 'Carpeta de desarrollador'
}

function ExtensionCard({
  extension,
  busy,
  onToggle,
  onUninstall
}: {
  extension: BrowserExtensionInfo
  busy: boolean
  onToggle: (extension: BrowserExtensionInfo) => void
  onUninstall: (extension: BrowserExtensionInfo) => void
}): React.JSX.Element {
  return (
    <article className="extension-card">
      <div className="extension-card-main">
        <span className="extension-card-icon">
          <Puzzle size={19} />
        </span>
        <div className="extension-card-copy">
          <strong>{extension.name}</strong>
          <small>
            Versión {extension.version} · {sourceLabel(extension.source)}
          </small>
        </div>
        {extension.signatureVerified && (
          <span className="extension-signature" title="Firma CRX3 verificada">
            <ShieldCheck size={16} />
          </span>
        )}
      </div>
      {extension.error && <p className="extension-error">{extension.error}</p>}
      {extension.incompatibilities.length > 0 && (
        <ul className="extension-incompatibility-list" role="alert">
          {extension.incompatibilities.map((issue) => (
            <li key={issue}>{issue}</li>
          ))}
        </ul>
      )}
      {extension.warnings.length > 0 && (
        <ul className="extension-warning-list">
          {extension.warnings.map((warning) => (
            <li key={warning}>{warning}</li>
          ))}
        </ul>
      )}
      {(extension.permissions.length > 0 || extension.hostPermissions.length > 0) && (
        <details className="extension-permission-details">
          <summary>
            Permisos solicitados (
            {extension.permissions.length + extension.hostPermissions.length})
          </summary>
          <ul>
            {[...extension.permissions, ...extension.hostPermissions].map((permission) => (
              <li key={permission}>{permission}</li>
            ))}
          </ul>
        </details>
      )}
      <div className="extension-card-actions">
        <label className="extension-toggle">
          <input
            checked={extension.enabled}
            disabled={busy}
            onChange={() => onToggle(extension)}
            type="checkbox"
          />
          <span>{extension.enabled ? 'Activada' : 'Desactivada'}</span>
        </label>
        <button
          aria-label={`Desinstalar ${extension.name}`}
          className="extension-remove-button"
          disabled={busy}
          onClick={() => onUninstall(extension)}
          type="button"
        >
          <Trash2 size={15} />
          Desinstalar
        </button>
      </div>
    </article>
  )
}

function ExtensionManagerPanel({
  currentUrl,
  storeInstallRequest
}: ExtensionManagerPanelProps): React.JSX.Element {
  const [state, setState] = useState<BrowserExtensionState>({ extensions: [], warnings: [] })
  const [pending, setPending] = useState<StagedBrowserExtension | null>(null)
  const [progress, setProgress] = useState<ExtensionInstallProgress | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const pendingToken = useRef<string | null>(null)
  const canInstallFromStore = isChromeWebStoreDetail(currentUrl)

  const refresh = useCallback(async (): Promise<void> => {
    setState(await window.browser.getExtensions())
  }, [])

  useEffect(() => {
    void window.browser
      .getExtensions()
      .then(setState)
      .catch((cause: unknown) => {
        setError(cause instanceof Error ? cause.message : 'No se pudieron leer las extensiones.')
      })
    return window.browser.onExtensionsUpdated(setState)
  }, [])

  useEffect(() => window.browser.onExtensionInstallProgress(setProgress), [])

  useEffect(
    () => () => {
      const token = pendingToken.current
      if (token) void window.browser.cancelExtensionInstall(token)
    },
    []
  )

  const stageInstall = useCallback(
    async (action: () => Promise<StagedBrowserExtension | null>): Promise<void> => {
      setBusy(true)
      setError('')
      setSuccess('')
      setProgress(null)
      try {
        const staged = await action()
        if (staged) {
          pendingToken.current = staged.token
          setPending(staged)
        }
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : 'No se pudo preparar la extensión.')
      } finally {
        setBusy(false)
        setProgress(null)
      }
    },
    []
  )

  useEffect(() => {
    if (storeInstallRequest === 0) return
    const timer = window.setTimeout(
      () => void stageInstall(() => window.browser.stageWebStoreExtension()),
      0
    )
    return () => window.clearTimeout(timer)
  }, [stageInstall, storeInstallRequest])

  const cancelInstall = async (): Promise<void> => {
    const token = pendingToken.current
    pendingToken.current = null
    setPending(null)
    if (!token) return
    try {
      await window.browser.cancelExtensionInstall(token)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo cancelar la instalación.')
    }
  }

  const confirmInstall = async (): Promise<void> => {
    if (!pending) return
    setBusy(true)
    setError('')
    try {
      const installed = await window.browser.confirmExtensionInstall(pending.token)
      pendingToken.current = null
      setPending(null)
      setSuccess(`${installed.name} se instaló correctamente.`)
      await refresh()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo instalar la extensión.')
    } finally {
      setBusy(false)
    }
  }

  const toggleExtension = async (extension: BrowserExtensionInfo): Promise<void> => {
    setBusy(true)
    setError('')
    try {
      await window.browser.setExtensionEnabled(extension.id, !extension.enabled)
      await refresh()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo cambiar la extensión.')
    } finally {
      setBusy(false)
    }
  }

  const uninstallExtension = async (extension: BrowserExtensionInfo): Promise<void> => {
    if (!window.confirm(`¿Desinstalar "${extension.name}"?`)) return
    setBusy(true)
    setError('')
    try {
      await window.browser.uninstallExtension(extension.id)
      await refresh()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo desinstalar la extensión.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-label="Administrar extensiones" className="extension-manager">
      <div className="extension-manager-intro">
        <p>
          Electron admite solo parte de las APIs de Chrome. Revisa los permisos y avisos antes de
          instalar; una extensión puede no ser totalmente compatible.
        </p>
        <div className="extension-install-actions">
          <button
            disabled={busy || !canInstallFromStore}
            onClick={() => void stageInstall(() => window.browser.stageWebStoreExtension())}
            type="button"
          >
            <Download size={16} />
            Instalar desde esta página de Web Store
          </button>
          <button
            disabled={busy}
            onClick={() => void stageInstall(() => window.browser.stageLocalExtension('folder'))}
            type="button"
          >
            <FolderOpen size={16} />
            Instalar carpeta
          </button>
          <button
            disabled={busy}
            onClick={() => void stageInstall(() => window.browser.stageLocalExtension('crx'))}
            type="button"
          >
            <Puzzle size={16} />
            Instalar paquete CRX3
          </button>
        </div>
        {!canInstallFromStore && (
          <small className="extension-store-hint">
            Para instalar desde Web Store, abre la página de detalles de una extensión.
          </small>
        )}
      </div>

      {progress && (
        <p className="extension-progress" role="status">
          {progress.phase}
          {progress.totalBytes > 0 &&
            ` ${Math.round((progress.receivedBytes / progress.totalBytes) * 100)}%`}
        </p>
      )}
      {error && (
        <p className="extension-error-banner" role="alert">
          <AlertCircle size={16} />
          {error}
        </p>
      )}
      {success && (
        <p className="extension-success-banner" role="status">
          <ShieldCheck size={16} />
          {success}
        </p>
      )}
      {state.warnings.map((warning) => (
        <p className="extension-error-banner" key={warning} role="status">
          <AlertCircle size={16} />
          {warning}
        </p>
      ))}

      {state.extensions.length ? (
        <div className="extension-list">
          {state.extensions.map((extension) => (
            <ExtensionCard
              busy={busy}
              extension={extension}
              key={extension.id}
              onToggle={(item) => void toggleExtension(item)}
              onUninstall={(item) => void uninstallExtension(item)}
            />
          ))}
        </div>
      ) : (
        <p className="empty-panel">Todavía no hay extensiones instaladas.</p>
      )}

      {pending && (
        <div className="extension-dialog-backdrop">
          <section
            aria-labelledby="extension-dialog-title"
            aria-modal="true"
            className="extension-confirm-dialog"
            role="dialog"
          >
            <h2 id="extension-dialog-title">Instalar {pending.name}</h2>
            <p>
              Versión {pending.version}
              {pending.id ? ` · ID ${pending.id}` : ''}
            </p>
            <p className="extension-source-notice">
              {pending.signatureVerified
                ? 'La firma CRX3 del paquete es válida. Esto no garantiza compatibilidad total con Electron.'
                : 'La carpeta no tiene una firma CRX verificada. Instálala solo si confías en su origen.'}
            </p>
            {pending.source === 'chrome-web-store' && (
              <p className="extension-source-notice">
                El paquete se obtiene del servicio de actualización utilizado por Chromium, que no
                es una API pública estable de Chrome Web Store.
              </p>
            )}
            {pending.permissions.length + pending.hostPermissions.length > 0 ? (
              <div className="extension-review-permissions">
                <strong>Permisos solicitados</strong>
                <ul>
                  {[...pending.permissions, ...pending.hostPermissions].map((permission) => (
                    <li key={permission}>{permission}</li>
                  ))}
                </ul>
              </div>
            ) : (
              <p>El manifiesto no declara permisos explícitos.</p>
            )}
            {pending.warnings.length > 0 && (
              <ul className="extension-warning-list">
                {pending.warnings.map((warning) => (
                  <li key={warning}>{warning}</li>
                ))}
              </ul>
            )}
            {pending.incompatibilities.length > 0 && (
              <div className="extension-incompatibility-notice" role="alert">
                <strong>No compatible con esta versión de Electron</strong>
                <ul>
                  {pending.incompatibilities.map((issue) => (
                    <li key={issue}>{issue}</li>
                  ))}
                </ul>
              </div>
            )}
            <div className="extension-dialog-actions">
              <button disabled={busy} onClick={() => void cancelInstall()} type="button">
                Cancelar
              </button>
              <button
                disabled={busy || pending.incompatibilities.length > 0}
                onClick={() => void confirmInstall()}
                type="button"
              >
                {busy
                  ? 'Instalando…'
                  : pending.incompatibilities.length
                    ? 'No se puede instalar'
                    : 'Confirmar instalación'}
              </button>
            </div>
          </section>
        </div>
      )}
    </section>
  )
}

export default ExtensionManagerPanel
