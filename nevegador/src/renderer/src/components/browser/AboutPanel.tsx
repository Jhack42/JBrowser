import { Check, Download, Globe2, RefreshCw, RotateCcw } from 'lucide-react'
import type { BrowserUpdateState, BrowserUpdateStatus } from '../../../../preload/types'

interface AboutPanelProps {
  updateState: BrowserUpdateState | null
  actionError: string
  onCheckForUpdates: () => void
  onInstallUpdate: () => void
}

const statusLabels: Record<BrowserUpdateStatus, string> = {
  unsupported: 'Las actualizaciones automáticas no están disponibles en esta versión.',
  idle: 'Puedes buscar actualizaciones cuando quieras.',
  checking: 'Buscando actualizaciones…',
  'up-to-date': 'El navegador está actualizado.',
  available: 'Nueva actualización disponible; se está descargando en segundo plano.',
  downloading: 'Descargando actualización…',
  downloaded: 'La actualización está lista para instalar.',
  error: 'No se pudo completar la actualización.'
}

function formatCheckedAt(timestamp: number | undefined): string {
  if (!timestamp) return 'Aún no se ha comprobado'
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short'
  }).format(new Date(timestamp))
}

function formatReleaseDate(value: string): string | undefined {
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return undefined
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date)
}

function AboutPanel({
  updateState,
  actionError,
  onCheckForUpdates,
  onInstallUpdate
}: AboutPanelProps): React.JSX.Element {
  const isBusy =
    updateState?.status === 'checking' ||
    updateState?.status === 'available' ||
    updateState?.status === 'downloading' ||
    updateState?.status === 'downloaded'
  const canCheck = Boolean(updateState?.supported) && !isBusy
  const statusLabel =
    updateState?.status === 'error'
      ? (updateState.message ?? 'No se pudo completar la actualización.')
      : updateState
        ? statusLabels[updateState.status]
        : 'Cargando el estado del actualizador…'
  const releaseDate = updateState?.releaseDate
    ? formatReleaseDate(updateState.releaseDate)
    : undefined

  return (
    <section aria-label="Acerca del navegador" className="about-update-card">
      <div className="about-update-brand">
        <span className="about-update-icon">
          <Globe2 size={26} />
        </span>
        <div>
          <h2>Navegador</h2>
          <p>Una forma más tranquila de explorar la web.</p>
        </div>
      </div>

      <div className="about-update-details">
        <div>
          <span>Versión instalada</span>
          <strong>{updateState?.currentVersion ?? 'Cargando…'}</strong>
        </div>
        <div>
          <span>Última versión disponible</span>
          <strong>{updateState?.latestVersion ?? 'Sin comprobar'}</strong>
        </div>
        <div>
          <span>Última comprobación</span>
          <strong>{formatCheckedAt(updateState?.checkedAt)}</strong>
        </div>
      </div>

      <p
        className={`about-update-status about-update-status-${updateState?.status ?? 'idle'}`}
        role={updateState?.status === 'error' || actionError ? 'alert' : 'status'}
      >
        {updateState?.status === 'up-to-date' && <Check aria-hidden="true" size={15} />}
        {updateState?.status === 'downloading' && <Download aria-hidden="true" size={15} />}
        {statusLabel}
        {updateState?.status === 'unsupported' && updateState.message && ` ${updateState.message}`}
        {updateState?.status === 'downloaded' && updateState.message && ` ${updateState.message}`}
      </p>

      {updateState?.status === 'downloading' && (
        <div
          aria-label={`Descarga ${Math.round(updateState.progressPercent ?? 0)}%`}
          aria-valuemax={100}
          aria-valuemin={0}
          aria-valuenow={Math.round(updateState.progressPercent ?? 0)}
          className="about-update-progress"
          role="progressbar"
        >
          <div className="about-update-progress-track">
            <span style={{ width: `${updateState.progressPercent ?? 0}%` }} />
          </div>
          <small>{Math.round(updateState.progressPercent ?? 0)}%</small>
        </div>
      )}

      {updateState?.releaseNotes && (
        <div className="about-release-notes">
          <h3>Cambios de la versión {updateState.latestVersion}</h3>
          {releaseDate && <small>Publicada el {releaseDate}</small>}
          <pre>{updateState.releaseNotes}</pre>
        </div>
      )}

      {actionError && (
        <p className="about-update-error" role="alert">
          {actionError}
        </p>
      )}

      <div className="about-update-actions">
        <button
          className="about-update-check"
          disabled={!canCheck}
          onClick={onCheckForUpdates}
          type="button"
        >
          <RefreshCw size={15} />
          {updateState?.status === 'checking' ? 'Buscando…' : 'Buscar actualizaciones'}
        </button>
        {updateState?.status === 'downloaded' && (
          <button className="about-update-install" onClick={onInstallUpdate} type="button">
            <RotateCcw size={15} />
            Reiniciar e instalar
          </button>
        )}
      </div>
    </section>
  )
}

export default AboutPanel
