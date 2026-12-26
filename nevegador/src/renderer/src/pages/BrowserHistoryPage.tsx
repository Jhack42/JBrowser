import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Activity,
  ArrowRightLeft,
  Copy,
  ExternalLink,
  Globe2,
  MousePointer2,
  MoreVertical,
  Search,
  Trash2
} from 'lucide-react'
import type {
  BrowserActivityEvent,
  BrowserDevice,
  BrowserHistoryVisit
} from '../../../preload/types'

const pageSize = 100

interface VisitGroup {
  id: string
  title: string
  visits: BrowserHistoryVisit[]
}

function localDayNumber(date: Date): number {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())
}

function getActivityLabel(event: BrowserActivityEvent): string {
  switch (event.type) {
    case 'session_started':
      return 'Se inició el navegador'
    case 'session_ended':
      return 'Se cerró la ventana del navegador'
    case 'window_focused':
      return 'Ventana enfocada'
    case 'window_blurred':
      return 'Ventana en segundo plano'
    case 'tab_opened':
      return 'Se abrió una pestaña'
    case 'tab_activated':
      return 'Cambio a otra pestaña'
    case 'tab_closed':
      return 'Se cerró una pestaña'
    case 'navigation':
      return 'Navegación en la pestaña'
    case 'page_reloaded':
      return 'Se recargó la página'
    case 'page_interaction':
      if (event.interactionType === 'link_click') return 'Clic en un enlace'
      if (event.interactionType === 'button_click') return 'Clic en un botón'
      if (event.interactionType === 'media_play') return 'Interacción con un medio'
      return 'Interacción en la página'
  }
}

function HistoryFavicon({ visit }: { visit: BrowserHistoryVisit }): React.JSX.Element {
  const [failed, setFailed] = useState(false)
  const [fallbackAttempted, setFallbackAttempted] = useState(false)
  const url = fallbackAttempted || !visit.faviconUrl ? visit.faviconFallbackUrl : visit.faviconUrl

  if (!url || failed) return <Globe2 className="h-[17px] w-[17px]" size={17} />
  return (
    <img
      alt=""
      className="h-5 w-5 object-contain"
      onError={() => {
        if (
          !fallbackAttempted &&
          visit.faviconFallbackUrl &&
          visit.faviconFallbackUrl !== visit.faviconUrl
        ) {
          setFallbackAttempted(true)
        } else {
          setFailed(true)
        }
      }}
      src={url}
    />
  )
}

function groupVisits(visits: BrowserHistoryVisit[], now: Date): VisitGroup[] {
  const groups = new Map<string, VisitGroup>()
  const today = localDayNumber(now)

  for (const visit of visits) {
    const date = new Date(visit.visitedAt)
    const dayDifference = Math.floor((today - localDayNumber(date)) / 86_400_000)
    let id: string
    let title: string
    if (dayDifference <= 0) {
      id = 'today'
      title = `Hoy - ${new Intl.DateTimeFormat(undefined, {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric'
      }).format(now)}`
    } else if (dayDifference === 1) {
      id = 'yesterday'
      title = 'Ayer'
    } else if (dayDifference < 7) {
      id = 'last-seven-days'
      title = 'Últimos 7 días'
    } else if (dayDifference < 30) {
      id = 'last-thirty-days'
      title = 'Últimos 30 días'
    } else {
      id = `${date.getFullYear()}-${date.getMonth()}`
      title = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(date)
    }

    const group = groups.get(id)
    if (group) group.visits.push(visit)
    else groups.set(id, { id, title, visits: [visit] })
  }
  return [...groups.values()]
}

function HistoryVisitRow({
  visit,
  selected,
  onSelect,
  onOpen,
  onCopy,
  onDelete
}: {
  visit: BrowserHistoryVisit
  selected: boolean
  onSelect: (id: string, selected: boolean) => void
  onOpen: (url: string, disposition: 'current' | 'new') => void
  onCopy: (url: string) => void
  onDelete: (id: string) => void
}): React.JSX.Element {
  const time = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(
    visit.visitedAt
  )

  return (
    <article className="group relative grid min-h-[62px] grid-cols-[26px_58px_25px_minmax(0,1fr)_36px] items-center gap-3 px-3 py-2 hover:bg-[#22252d] max-[640px]:grid-cols-[22px_44px_20px_minmax(0,1fr)_32px] max-[640px]:gap-2 max-[640px]:p-2">
      <label className="grid place-items-center">
        <input
          aria-label={`Seleccionar ${visit.title}`}
          checked={selected}
          className="m-0 h-4 w-4 cursor-pointer accent-[#8ab4f8]"
          onChange={(event) => onSelect(visit.id, event.currentTarget.checked)}
          type="checkbox"
        />
      </label>
      <time
        className="text-xs tabular-nums text-[#a9adba]"
        dateTime={new Date(visit.visitedAt).toISOString()}
      >
        {time}
      </time>
      <span className="grid h-5 w-5 place-items-center text-[#a8adba]" aria-hidden="true">
        <HistoryFavicon
          key={`${visit.id}:${visit.faviconUrl ?? ''}:${visit.faviconFallbackUrl ?? ''}`}
          visit={visit}
        />
      </span>
      <button
        className="flex min-w-0 flex-col items-start gap-1 border-0 bg-transparent py-[3px] text-left"
        onClick={() => onOpen(visit.url, 'current')}
        title={visit.url}
        type="button"
      >
        <strong className="max-w-full overflow-hidden text-ellipsis whitespace-nowrap text-[13px] font-medium text-[#e8eaf0] group-hover:underline">
          {visit.title || visit.url}
        </strong>
        <span className="max-w-full overflow-hidden text-ellipsis whitespace-nowrap text-[11px] text-[#a9adba]">
          {visit.domain}
        </span>
      </button>
      <details className="group relative justify-self-end">
        <summary
          aria-label={`Acciones para ${visit.title}`}
          className="grid h-8 w-8 list-none cursor-pointer place-items-center rounded-full text-[#b7bac4] hover:bg-[#343842] hover:text-white group-open:bg-[#343842] group-open:text-white [&::-webkit-details-marker]:hidden"
          title="Más opciones"
        >
          <MoreVertical size={18} />
        </summary>
        <div className="absolute top-9 right-0 z-[3] w-[210px] rounded-[10px] border border-[#373b46] bg-[#252831] p-[5px] shadow-[0_10px_28px_rgb(0,0,0,0.35)]">
          <button
            className="flex w-full items-center gap-[9px] rounded-md border-0 bg-transparent px-2.5 py-[9px] text-left text-xs text-[#e6e8ed] hover:bg-[#383c47]"
            onClick={() => onOpen(visit.url, 'new')}
            type="button"
          >
            <ExternalLink size={15} />
            Abrir en una pestaña nueva
          </button>
          <button
            className="flex w-full items-center gap-[9px] rounded-md border-0 bg-transparent px-2.5 py-[9px] text-left text-xs text-[#e6e8ed] hover:bg-[#383c47]"
            onClick={() => onCopy(visit.url)}
            type="button"
          >
            <Copy size={15} />
            Copiar enlace
          </button>
          <button
            className="flex w-full items-center gap-[9px] rounded-md border-0 bg-transparent px-2.5 py-[9px] text-left text-xs text-[#ff9a9a] hover:bg-[#383c47]"
            onClick={() => onDelete(visit.id)}
            type="button"
          >
            <Trash2 size={15} />
            Quitar del historial
          </button>
        </div>
      </details>
    </article>
  )
}

export default function BrowserHistoryPage(): React.JSX.Element {
  const [searchText, setSearchText] = useState('')
  const [query, setQuery] = useState('')
  const [visits, setVisits] = useState<BrowserHistoryVisit[]>([])
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set())
  const [offset, setOffset] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [refreshVersion, setRefreshVersion] = useState(0)
  const [viewMode, setViewMode] = useState<'list' | 'timeline'>('list')
  const [timelineEvents, setTimelineEvents] = useState<BrowserActivityEvent[]>([])
  const [devices, setDevices] = useState<BrowserDevice[]>([])
  const [deviceId, setDeviceId] = useState('')
  const [localDeviceId, setLocalDeviceId] = useState('')
  const [syncError, setSyncError] = useState('')
  const [interactionTrackingEnabled, setInteractionTrackingEnabled] = useState(false)

  const refresh = useCallback(() => {
    setOffset(0)
    setLoading(true)
    setRefreshVersion((version) => version + 1)
  }, [])

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setQuery(searchText.trim())
      setOffset(0)
    }, 200)
    return () => window.clearTimeout(timeout)
  }, [searchText])

  useEffect(() => {
    let cancelled = false
    void window.browserHistory
      .getPage({ query, offset, limit: pageSize })
      .then((page) => {
        if (cancelled) return
        setError('')
        setVisits((current) => (offset === 0 ? page.visits : [...current, ...page.visits]))
        setHasMore(page.hasMore)
      })
      .catch((cause: unknown) => {
        if (cancelled) return
        setError(cause instanceof Error ? cause.message : 'No se pudo cargar el historial.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [offset, query, refreshVersion])

  useEffect(
    () =>
      window.browserHistory.onUpdated(() => {
        refresh()
      }),
    [refresh]
  )

  useEffect(() => {
    let cancelled = false
    void window.browserHistory
      .getTimeline(deviceId || undefined)
      .then((result) => {
        if (cancelled) return
        setTimelineEvents(result.events)
        setDevices(result.devices)
        setLocalDeviceId(result.localDeviceId)
        setSyncError(result.syncError ?? '')
        setDeviceId((current) => current || result.deviceId)
        setInteractionTrackingEnabled(result.interactionTrackingEnabled)
      })
      .catch((cause: unknown) => {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : 'No se pudo cargar la línea de tiempo.')
        }
      })
    return () => {
      cancelled = true
    }
  }, [deviceId, refreshVersion])

  const groups = useMemo(() => groupVisits(visits, new Date()), [visits])
  const orderedTimeline = useMemo(
    () =>
      [...timelineEvents].sort((a, b) => a.occurredAt - b.occurredAt || a.id.localeCompare(b.id)),
    [timelineEvents]
  )

  const setVisitSelected = (id: string, checked: boolean): void => {
    setSelectedIds((current) => {
      const next = new Set(current)
      if (checked) next.add(id)
      else next.delete(id)
      return next
    })
  }

  const deleteVisits = async (ids: string[]): Promise<void> => {
    try {
      await window.browserHistory.deleteVisits(ids)
      setSelectedIds((current) => {
        const next = new Set(current)
        ids.forEach((id) => next.delete(id))
        return next
      })
      setNotice(ids.length === 1 ? 'Se quitó la visita del historial.' : 'Se quitaron las visitas.')
      refresh()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudieron eliminar las visitas.')
    }
  }

  const openVisit = (url: string, disposition: 'current' | 'new'): void => {
    void window.browserHistory.open(url, disposition).catch((cause: unknown) => {
      setError(cause instanceof Error ? cause.message : 'No se pudo abrir la página.')
    })
  }

  const copyUrl = (url: string): void => {
    void window.browserHistory
      .copyUrl(url)
      .then(() => setNotice('Se copió el enlace.'))
      .catch((cause: unknown) => {
        setError(cause instanceof Error ? cause.message : 'No se pudo copiar el enlace.')
      })
  }

  const clearHistory = (): void => {
    if (!window.confirm('¿Eliminar todo el historial de navegación?')) return
    void window.browserHistory
      .clear()
      .then(() => {
        setSelectedIds(new Set())
        setNotice('Se eliminó todo el historial.')
        refresh()
      })
      .catch((cause: unknown) => {
        setError(cause instanceof Error ? cause.message : 'No se pudo borrar el historial.')
      })
  }

  return (
    <main className="min-h-screen min-w-[420px] bg-[#111318] text-[#e8eaf0] [color-scheme:dark] [font-family:Inter,'Segoe_UI',sans-serif] [font-synthesis:none] [text-rendering:optimizeLegibility]">
      <header className="sticky top-0 z-[2] border-b border-[#292c34] bg-[#111318]/[0.96] backdrop-blur-[14px]">
        <div className="mx-auto flex min-h-[116px] w-[min(calc(100%_-_48px),960px)] items-center justify-between gap-8 max-[640px]:w-[calc(100%_-_28px)] max-[640px]:flex-col max-[640px]:items-stretch max-[640px]:justify-center max-[640px]:gap-[14px] max-[640px]:py-4">
          <div>
            <h1 className="text-[26px] font-semibold tracking-[-0.035em]">Historial</h1>
            <p className="mt-[7px] text-[13px] text-[#a4a8b3]">
              Busca y administra las páginas que visitaste.
            </p>
          </div>
          <label className="flex h-11 w-[min(430px,54%)] items-center gap-[11px] rounded-xl border border-[#383b45] bg-[#20232a] px-[14px] text-[#a9adba] focus-within:border-[#8ab4f8] focus-within:shadow-[0_0_0_2px_rgb(138_180_248_/_18%)] max-[640px]:w-full">
            <Search aria-hidden="true" size={18} />
            <input
              aria-label="Buscar en el historial"
              className="w-full min-w-0 border-0 bg-transparent text-sm text-[#e8eaf0] outline-0 placeholder:text-[#999eaa]"
              onChange={(event) => {
                setSearchText(event.currentTarget.value)
                setLoading(true)
              }}
              placeholder="Buscar en el historial"
              type="search"
              value={searchText}
            />
          </label>
        </div>
      </header>
      <section className="mx-auto w-[min(calc(100%_-_48px),960px)] pb-16 pt-[22px] max-[640px]:w-[calc(100%_-_28px)]">
        <div className="mb-3 flex min-h-[42px] items-center justify-between gap-4 text-xs text-[#a9adba] max-[640px]:flex-col max-[640px]:items-start">
          <span>
            {selectedIds.size ? `${selectedIds.size} seleccionadas` : `${visits.length} visitas`}
          </span>
          <div className="flex items-center gap-2 max-[640px]:flex-wrap">
            <div className="inline-flex rounded-lg border border-[#393d47] bg-[#20232a] p-1">
              <button
                aria-pressed={viewMode === 'list'}
                className={`rounded-md px-3 py-1.5 ${viewMode === 'list' ? 'bg-[#383c47] text-white' : 'text-[#b7bac4] hover:text-white'}`}
                onClick={() => setViewMode('list')}
                type="button"
              >
                Lista
              </button>
              <button
                aria-pressed={viewMode === 'timeline'}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 ${viewMode === 'timeline' ? 'bg-[#383c47] text-white' : 'text-[#b7bac4] hover:text-white'}`}
                onClick={() => setViewMode('timeline')}
                type="button"
              >
                <Activity size={14} />
                Línea de tiempo
              </button>
            </div>
            {selectedIds.size > 0 && (
              <button
                className="inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border border-[#393d47] bg-[#20232a] px-3 text-xs text-[#e3e5eb] hover:bg-[#2b2e37]"
                onClick={() => void deleteVisits([...selectedIds])}
                type="button"
              >
                <Trash2 size={16} />
                Eliminar seleccionadas
              </button>
            )}
            <button
              className="inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border border-[#393d47] bg-[#20232a] px-3 text-xs text-[#e3e5eb] hover:bg-[#2b2e37]"
              onClick={clearHistory}
              type="button"
            >
              <Trash2 size={16} />
              Borrar datos de navegación
            </button>
          </div>
        </div>

        {error && (
          <p className="mb-[14px] text-xs text-[#ff9a9a]" role="alert">
            {error}
          </p>
        )}
        {notice && (
          <p className="mb-[14px] text-xs text-[#a8c7fa]" role="status">
            {notice}
          </p>
        )}
        {syncError && viewMode === 'timeline' && (
          <p className="mb-[14px] text-xs text-[#ffcf8a]" role="status">
            El historial de este dispositivo sigue disponible localmente. {syncError}
          </p>
        )}

        {viewMode === 'list' &&
          groups.map((group) => (
            <section aria-label={group.title} className="my-[25px] mb-[30px]" key={group.id}>
              <h2 className="mb-2.5 ml-1 text-[15px] font-semibold text-[#e8eaf0]">
                {group.title}
              </h2>
              <div className="overflow-visible rounded-xl border border-[#292c34] bg-[#191b21] divide-y divide-[#292c34]">
                {group.visits.map((visit) => (
                  <HistoryVisitRow
                    key={visit.id}
                    onCopy={copyUrl}
                    onDelete={(id) => void deleteVisits([id])}
                    onOpen={openVisit}
                    onSelect={setVisitSelected}
                    selected={selectedIds.has(visit.id)}
                    visit={visit}
                  />
                ))}
              </div>
            </section>
          ))}

        {viewMode === 'timeline' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#292c34] bg-[#191b21] px-4 py-3">
              <label className="flex items-center gap-2 text-xs text-[#d5d8e0]">
                Dispositivo
                <select
                  aria-label="Filtrar línea de tiempo por dispositivo"
                  className="rounded-md border border-[#393d47] bg-[#20232a] px-2 py-1.5 text-xs text-white"
                  onChange={(event) => setDeviceId(event.currentTarget.value)}
                  value={deviceId}
                >
                  {devices.map((device) => (
                    <option key={device.id} value={device.id}>
                      {device.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="inline-flex items-center gap-2 text-xs text-[#d5d8e0]">
                <input
                  checked={interactionTrackingEnabled}
                  className="h-4 w-4 accent-[#8ab4f8]"
                  disabled={deviceId !== localDeviceId}
                  onChange={(event) => {
                    const enabled = event.currentTarget.checked
                    setInteractionTrackingEnabled(enabled)
                    void window.browserHistory
                      .setInteractionTracking(enabled)
                      .catch((cause: unknown) => {
                        setInteractionTrackingEnabled(!enabled)
                        setError(
                          cause instanceof Error
                            ? cause.message
                            : 'No se pudo guardar la preferencia.'
                        )
                      })
                  }}
                  type="checkbox"
                />
                Registrar clics en enlaces, botones y medios
              </label>
            </div>
            <p className="text-[11px] leading-5 text-[#9297a4]">
              Los clics son opcionales. No se guardan teclas, texto, contenido de formularios ni
              texto de los controles.
            </p>
            {orderedTimeline.length === 0 ? (
              <div className="flex min-h-[180px] flex-col items-center justify-center gap-3 text-sm text-[#a9adba]">
                <Activity size={28} />
                <p>No hay actividad registrada en este dispositivo.</p>
              </div>
            ) : (
              <ol className="relative ml-3 border-l border-[#424754]">
                {orderedTimeline.map((event) => (
                  <li className="relative pb-5 pl-6" key={event.id}>
                    <span className="absolute -left-[9px] top-1 grid h-[18px] w-[18px] place-items-center rounded-full border border-[#68758c] bg-[#20232a] text-[#a8c7fa]">
                      {event.type === 'tab_activated' ? (
                        <ArrowRightLeft size={11} />
                      ) : event.type === 'page_interaction' ? (
                        <MousePointer2 size={11} />
                      ) : (
                        <Activity size={11} />
                      )}
                    </span>
                    <div className="rounded-lg border border-[#292c34] bg-[#191b21] px-3 py-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <strong className="text-xs font-medium text-[#e8eaf0]">
                          {getActivityLabel(event)}
                        </strong>
                        <time
                          className="text-[11px] tabular-nums text-[#9297a4]"
                          dateTime={new Date(event.occurredAt).toISOString()}
                        >
                          {new Intl.DateTimeFormat(undefined, {
                            hour: 'numeric',
                            minute: '2-digit',
                            second: '2-digit'
                          }).format(event.occurredAt)}
                        </time>
                      </div>
                      {event.title && (
                        <p className="mt-1 truncate text-xs text-[#d5d8e0]">{event.title}</p>
                      )}
                      {event.url && (
                        <p className="mt-1 truncate text-[11px] text-[#9297a4]">{event.url}</p>
                      )}
                      {event.destinationUrl && (
                        <p className="mt-1 truncate text-[11px] text-[#a8c7fa]">
                          Hacia: {event.destinationUrl}
                        </p>
                      )}
                      {event.tabId && (
                        <p className="mt-1 text-[10px] text-[#737987]">
                          Pestaña {event.tabId.slice(0, 8)}
                        </p>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </div>
        )}

        {!loading && viewMode === 'list' && visits.length === 0 && (
          <div className="flex min-h-[220px] flex-col items-center justify-center gap-3 text-sm text-[#a9adba]">
            <Globe2 className="h-[30px] w-[30px]" size={30} />
            <p className="text-center">
              {query ? 'No se encontraron visitas.' : 'Todavía no hay páginas en tu historial.'}
            </p>
          </div>
        )}
        {loading && (
          <p className="flex min-h-[70px] items-center justify-center gap-3 text-sm text-[#a9adba]">
            Cargando historial…
          </p>
        )}
        {!loading && hasMore && (
          <button
            className="mx-auto my-[18px] flex min-w-[130px] items-center justify-center gap-2 rounded-lg border border-[#393d47] bg-[#20232a] px-3 text-xs text-[#e3e5eb] hover:bg-[#2b2e37]"
            onClick={() => {
              setLoading(true)
              setOffset((current) => current + pageSize)
            }}
            type="button"
          >
            Cargar más
          </button>
        )}
      </section>
    </main>
  )
}
