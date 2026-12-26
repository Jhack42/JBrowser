import { useCallback, useEffect, useState } from 'react'
import {
  AlertTriangle,
  Check,
  ChevronLeft,
  Cookie,
  Globe2,
  Info,
  LockKeyhole,
  ShieldAlert,
  ShieldCheck,
  X
} from 'lucide-react'
import type { SiteInfo, SitePermission } from '../../../../preload/types'

interface SiteInfoPopoverProps {
  tabId: string | undefined
  url: string
  panelOnly?: boolean
  onError?: (message: string) => void
}

const permissionRows: Array<{ key: SitePermission; label: string }> = [
  { key: 'camera', label: 'Cámara' },
  { key: 'microphone', label: 'Micrófono' },
  { key: 'location', label: 'Ubicación' },
  { key: 'notifications', label: 'Notificaciones' },
  { key: 'popups', label: 'Ventanas emergentes' },
  { key: 'automaticDownloads', label: 'Descargas automáticas' }
]

function getConnectionLabel(info: SiteInfo | null, url: string): string {
  if (!info)
    return url.startsWith('https:')
      ? 'Consultando el estado de seguridad…'
      : 'Información del sitio'
  switch (info.connectionState) {
    case 'secure':
      return 'Conexión HTTPS validada por Chromium'
    case 'not-secure':
      return 'Conexión no segura'
    case 'certificate-error':
      return 'Error al validar el certificado'
    case 'internal':
      return 'Página interna del navegador'
    case 'unknown':
      return info.protocol === 'https'
        ? 'HTTPS; validación aún no disponible'
        : 'No se pudo determinar la seguridad'
  }
}

function SiteInfoPopover({
  tabId,
  url,
  panelOnly = false,
  onError
}: SiteInfoPopoverProps): React.JSX.Element {
  const [open, setOpen] = useState(panelOnly)
  const [settingsView, setSettingsView] = useState(false)
  const [showCookies, setShowCookies] = useState(false)
  const [info, setInfo] = useState<SiteInfo | null>(null)
  const [loading, setLoading] = useState(panelOnly)
  const [busyPermission, setBusyPermission] = useState<SitePermission | null>(null)
  const [errorMessage, setErrorMessage] = useState('')
  const refresh = useCallback(async (): Promise<void> => {
    if (!tabId) return
    setLoading(true)
    try {
      setInfo(await window.browser.getSiteInfo(tabId))
      setErrorMessage('')
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'No se pudo consultar el sitio.')
    } finally {
      setLoading(false)
    }
  }, [tabId])

  const closePopover = useCallback((): void => {
    setOpen(false)
    setSettingsView(false)
    setShowCookies(false)
    if (panelOnly) {
      void window.browser.closeSiteInfoPopover().catch((error: unknown) => {
        const message =
          error instanceof Error ? error.message : 'No se pudo cerrar la información del sitio.'
        setErrorMessage(message)
        onError?.(message)
      })
    }
  }, [onError, panelOnly])

  useEffect(() => {
    if (!open || !tabId) return
    let cancelled = false
    void window.browser
      .getSiteInfo(tabId)
      .then((siteInfo) => {
        if (cancelled) return
        setInfo(siteInfo)
        setErrorMessage('')
        setLoading(false)
      })
      .catch((error: unknown) => {
        if (cancelled) return
        setErrorMessage(error instanceof Error ? error.message : 'No se pudo consultar el sitio.')
        setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [open, tabId, url])

  useEffect(() => {
    if (!open) return
    const removeListener = window.browser.onSiteSecurityUpdated((updatedTabId) => {
      if (updatedTabId === tabId) void refresh()
    })
    return removeListener
  }, [open, refresh, tabId])

  useEffect(() => {
    if (!open || !panelOnly) return
    const closeOnEscape = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') closePopover()
    }
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [closePopover, open, panelOnly])

  const changePermission = async (permission: SitePermission, allowed: boolean): Promise<void> => {
    if (!tabId) return
    setBusyPermission(permission)
    setErrorMessage('')
    try {
      setInfo(await window.browser.setSitePermission(tabId, permission, allowed))
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'No se pudo cambiar el permiso.')
    } finally {
      setBusyPermission(null)
    }
  }

  const clearSiteData = async (): Promise<void> => {
    if (!tabId) return
    setErrorMessage('')
    try {
      const cleared = await window.browser.clearSiteData(tabId)
      if (cleared) await refresh()
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'No se pudieron eliminar los datos del sitio.'
      )
    }
  }

  const connectionIcon =
    info?.connectionState === 'secure' ? (
      <ShieldCheck size={17} />
    ) : info?.connectionState === 'certificate-error' || info?.connectionState === 'not-secure' ? (
      <ShieldAlert size={17} />
    ) : info?.connectionState === 'internal' ? (
      <Info size={17} />
    ) : (
      <Globe2 size={17} />
    )

  return (
    <div className={panelOnly ? 'site-info-panel-window' : 'site-info-anchor'}>
      {!panelOnly && (
        <button
          aria-haspopup="dialog"
          aria-label="Información del sitio"
          className="address-security"
          disabled={!tabId}
          onClick={(event) => {
            if (!tabId) return
            const rect = event.currentTarget.getBoundingClientRect()
            void window.browser
              .openSiteInfoPopover(tabId, {
                x: rect.left,
                y: rect.top,
                width: rect.width,
                height: rect.height
              })
              .catch((error: unknown) => {
                const message =
                  error instanceof Error
                    ? error.message
                    : 'No se pudo abrir la información del sitio.'
                setErrorMessage(message)
                onError?.(message)
              })
          }}
          title="Información del sitio"
          type="button"
        >
          {url.startsWith('https:') ? (
            <LockKeyhole size={15} />
          ) : url.startsWith('http:') ? (
            <Globe2 size={15} />
          ) : (
            <Info size={16} />
          )}
        </button>
      )}
      {open && (
        <section
          aria-label="Información del sitio"
          aria-live="polite"
          className="site-info-popover"
          role="dialog"
        >
          <header className="site-info-header">
            {settingsView && (
              <button
                aria-label="Volver a información del sitio"
                className="site-info-icon-button"
                onClick={() => setSettingsView(false)}
                type="button"
              >
                <ChevronLeft size={17} />
              </button>
            )}
            <div className="site-info-heading">
              <span className={`site-info-status-icon ${info?.connectionState ?? 'unknown'}`}>
                {connectionIcon}
              </span>
              <div className="site-info-title-block">
                <strong>
                  {settingsView ? 'Configuración del sitio' : info?.domain || 'Sitio web'}
                </strong>
                {!settingsView && <span>{getConnectionLabel(info, url)}</span>}
              </div>
            </div>
            <button
              aria-label="Cerrar información del sitio"
              className="site-info-icon-button"
              onClick={closePopover}
              type="button"
            >
              <X size={16} />
            </button>
          </header>

          {loading && <div className="site-info-loading">Consultando información del sitio…</div>}
          {errorMessage && <div className="site-info-error">{errorMessage}</div>}
          {info && !loading && (
            <div className="site-info-content">
              {settingsView ? (
                <>
                  <p className="site-info-description">
                    Los cambios se guardan para este origen y se aplican a las próximas solicitudes
                    del sitio.
                  </p>
                  <PermissionList
                    busyPermission={busyPermission}
                    info={info}
                    onChange={(permission, allowed) => void changePermission(permission, allowed)}
                  />
                </>
              ) : (
                <>
                  {info.connectionState === 'certificate-error' && info.certificateError && (
                    <div className="site-info-certificate-error">
                      <AlertTriangle size={15} />
                      <div>
                        <strong>{info.certificateError.error}</strong>
                        <span>
                          Emitido para: {info.certificateError.subjectName || 'No disponible'}
                        </span>
                        <span>Emisor: {info.certificateError.issuerName || 'No disponible'}</span>
                        <span>Huella: {info.certificateError.fingerprint || 'No disponible'}</span>
                        {info.certificateError.validExpiry > 0 && (
                          <span>
                            Válido hasta:{' '}
                            {new Date(info.certificateError.validExpiry * 1000).toLocaleString()}
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                  <div className="site-info-section">
                    <div className="site-info-section-heading">Información de la página</div>
                    <dl className="site-info-page-details">
                      <dt>Protocolo</dt>
                      <dd>{info.protocol ? `${info.protocol}:` : 'No disponible'}</dd>
                      <dt>Dominio</dt>
                      <dd>{info.domain || 'No disponible'}</dd>
                      <dt>URL</dt>
                      <dd className="site-info-url" title={info.url}>
                        {info.url}
                      </dd>
                    </dl>
                  </div>

                  <div className="site-info-section">
                    <div className="site-info-section-heading">Permisos</div>
                    <PermissionList
                      busyPermission={busyPermission}
                      compact
                      info={info}
                      onChange={(permission, allowed) => void changePermission(permission, allowed)}
                    />
                    <button
                      className="site-info-link"
                      onClick={() => setSettingsView(true)}
                      type="button"
                    >
                      Configuración del sitio
                    </button>
                  </div>

                  <div className="site-info-section site-info-cookies">
                    <div className="site-info-section-heading">
                      <Cookie size={15} />
                      Cookies y datos del sitio
                    </div>
                    <button
                      aria-expanded={showCookies}
                      className="site-info-cookie-summary"
                      onClick={() => setShowCookies((current) => !current)}
                      type="button"
                    >
                      <span>
                        {info.cookies.length} cookie{info.cookies.length === 1 ? '' : 's'}
                      </span>
                      <span>{showCookies ? 'Ocultar' : 'Ver cookies'}</span>
                    </button>
                    {showCookies && (
                      <div className="site-info-cookie-list">
                        {info.cookies.length ? (
                          info.cookies.map((cookie) => (
                            <div
                              className="site-info-cookie"
                              key={`${cookie.domain}:${cookie.name}`}
                            >
                              <strong>{cookie.name}</strong>
                              <span>
                                {cookie.domain}
                                {cookie.httpOnly ? ' · HttpOnly' : ''}
                                {cookie.secure ? ' · Secure' : ''}
                                {cookie.session ? ' · Sesión' : ''}
                              </span>
                            </div>
                          ))
                        ) : (
                          <span>No se encontraron cookies para este origen.</span>
                        )}
                      </div>
                    )}
                    <p className="site-info-description">
                      Electron no permite enumerar todos los demás datos del origen. Puedes
                      eliminarlos junto con las cookies.
                    </p>
                    <button
                      className="site-info-danger-button"
                      disabled={!info.otherSiteDataCanBeCleared}
                      onClick={() => void clearSiteData()}
                      type="button"
                    >
                      Eliminar cookies y datos
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  )
}

interface PermissionListProps {
  info: SiteInfo
  compact?: boolean
  busyPermission: SitePermission | null
  onChange: (permission: SitePermission, allowed: boolean) => void
}

function PermissionList({
  info,
  compact = false,
  busyPermission,
  onChange
}: PermissionListProps): React.JSX.Element {
  return (
    <div className={`site-info-permissions${compact ? ' compact' : ''}`}>
      {permissionRows.map(({ key, label }) => (
        <div className="site-info-permission-row" key={key}>
          <span>{label}</span>
          <button
            aria-checked={info.permissions[key]}
            aria-label={`${label}: ${info.permissions[key] ? 'permitido' : 'bloqueado'}`}
            className={`site-info-toggle${info.permissions[key] ? ' enabled' : ''}`}
            disabled={!info.origin || busyPermission === key}
            onClick={() => onChange(key, !info.permissions[key])}
            role="switch"
            type="button"
          >
            <span className="site-info-toggle-knob">
              {info.permissions[key] && <Check size={10} />}
            </span>
          </button>
        </div>
      ))}
    </div>
  )
}

export default SiteInfoPopover
