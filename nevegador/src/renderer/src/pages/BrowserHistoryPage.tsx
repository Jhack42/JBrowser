import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  MarkerType,
  MiniMap,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import {
  Activity,
  Copy,
  ExternalLink,
  Globe2,
  MoreVertical,
  RefreshCw,
  Search,
  Trash2
} from 'lucide-react'
import type {
  BrowserActivityEvent,
  BrowserDevice,
  BrowserHistoryDeviceStatus,
  BrowserHistoryNavigationSyncStatus,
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

function getNavigationDomain(url?: string): string | undefined {
  if (!url) return undefined
  try {
    return new URL(url).hostname
  } catch {
    return undefined
  }
}

function getActivityLabel(event: BrowserActivityEvent): string {
  switch (event.type) {
    case 'session_started':
      return 'Se inició el navegador'
    case 'session_ended':
      return 'Se cerró el navegador'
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
    case 'tab_reordered':
      return 'Se movió la pestaña'
    case 'navigation':
      if (event.navigationSource === 'automatic') return 'Navegación interna'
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

interface HistoryFlowNodeData extends Record<string, unknown> {
  event: BrowserActivityEvent
  onOpen: (url: string) => void
  sourcePosition: Position
  targetPosition: Position
}

interface HistoryDayNodeData extends Record<string, unknown> {
  label: string
}

interface HistorySessionBoundaryNodeData extends Record<string, unknown> {
  event: BrowserActivityEvent
  vertical: boolean
}

interface HistoryTabLifecycleNodeData extends Record<string, unknown> {
  event: BrowserActivityEvent
  label: string
  tabId: string
  state: 'opened' | 'closed'
  redirectedToLabel?: string
  sourcePosition: Position
  targetPosition: Position
}

interface HistoryTabLaneNodeData extends Record<string, unknown> {
  points: { x: number; y: number }[]
  opened: boolean
  closed: boolean
  vertical: boolean
}

interface HistoryTabGridNodeData extends Record<string, unknown> {
  vertical: boolean
  length: number
  count: number
  segments: { points: { x: number; y: number }[] }[]
}

type HistoryFlowNode = Node<HistoryFlowNodeData, 'history-event'>
type HistoryDayNode = Node<HistoryDayNodeData, 'history-day'>
type HistorySessionBoundaryNode = Node<HistorySessionBoundaryNodeData, 'history-session-boundary'>
type HistoryTabLifecycleNode = Node<HistoryTabLifecycleNodeData, 'history-tab-lifecycle'>
type HistoryTabLaneNode = Node<HistoryTabLaneNodeData, 'history-tab-lane'>
type HistoryTabGridNode = Node<HistoryTabGridNodeData, 'history-tab-grid'>
type TimelineNode =
  | HistoryFlowNode
  | HistoryDayNode
  | HistorySessionBoundaryNode
  | HistoryTabLifecycleNode
  | HistoryTabLaneNode
  | HistoryTabGridNode
type TimelineDirection = 'TB' | 'BT' | 'LR' | 'RL'

function isSessionBoundaryEvent(event: BrowserActivityEvent): boolean {
  return event.type === 'session_started' || event.type === 'session_ended'
}

function HistoryFlowEventNode({ data }: NodeProps<HistoryFlowNode>): React.JSX.Element {
  const { event } = data
  const time = new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit'
  }).format(event.occurredAt)
  const pageUrl = event.url ?? ''
  const canOpen = /^https?:\/\//i.test(pageUrl)

  return (
    <article className="w-[238px] rounded-xl border border-[#3b4352] bg-[#1b2029] p-3 text-[#e8eaf0] shadow-[0_8px_24px_rgb(0,0,0,0.28)]">
      <Handle position={data.targetPosition} type="target" />
      <div className="flex items-start justify-between gap-2">
        {getActivityLabel(event) && (
          <strong className="min-w-0 text-[11px] font-semibold leading-4">
            {getActivityLabel(event)}
          </strong>
        )}
        <time className="shrink-0 text-[10px] tabular-nums text-[#9ca5b5]">{time}</time>
      </div>
      {event.navigationSource !== 'automatic' && event.title && (
        <p className="mt-2 truncate text-[11px] text-[#d9deea]" title={event.title}>
          {event.title}
        </p>
      )}
      {event.url && (
        <p className="mt-1 truncate text-[10px] text-[#9ca5b5]" title={event.url}>
          {event.url}
        </p>
      )}
      {event.destinationUrl && (
        <p className="mt-1 truncate text-[10px] text-[#a8c7fa]" title={event.destinationUrl}>
          Hacia: {event.destinationUrl}
        </p>
      )}
      {event.tabId && (
        <p className="mt-2 text-[9px] text-[#7f899b]">Pestaña {event.tabId.slice(0, 8)}</p>
      )}
      {canOpen && (
        <button
          className="mt-2 border-0 bg-transparent p-0 text-[10px] text-[#a8c7fa] hover:underline"
          onClick={(clickEvent) => {
            clickEvent.stopPropagation()
            data.onOpen(pageUrl)
          }}
          type="button"
        >
          Abrir página
        </button>
      )}
      <Handle position={data.sourcePosition} type="source" />
    </article>
  )
}

function HistoryFlowDayNode({ data }: NodeProps<HistoryDayNode>): React.JSX.Element {
  return (
    <div className="flex h-full w-full items-center rounded-lg border border-[#394456] bg-[#202a38] px-4 text-xs font-semibold tracking-wide text-[#c7d9f5] shadow-[0_4px_14px_rgb(0,0,0,0.2)]">
      {data.label}
    </div>
  )
}

function HistorySessionBoundaryNodeView({
  data
}: NodeProps<HistorySessionBoundaryNode>): React.JSX.Element {
  const started = data.event.type === 'session_started'
  const label = started ? 'Navegador iniciado' : 'Navegador cerrado'
  const time = new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit'
  }).format(data.event.occurredAt)

  return (
    <div
      aria-label={`${label} · ${time}`}
      className={`history-session-boundary ${data.vertical ? 'history-session-boundary--vertical-time' : 'history-session-boundary--horizontal-time'} ${started ? 'history-session-boundary--started' : 'history-session-boundary--ended'}`}
    >
      <span aria-hidden="true" className="history-session-boundary__line" />
      <span className="history-session-boundary__label">
        {label} · {time}
      </span>
    </div>
  )
}

function HistoryTabLifecycleNodeView({
  data
}: NodeProps<HistoryTabLifecycleNode>): React.JSX.Element {
  const opened = data.state === 'opened'
  const time = new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit'
  }).format(data.event.occurredAt)

  return (
    <div
      className={`history-tab-lifecycle ${opened ? 'history-tab-lifecycle--opened' : 'history-tab-lifecycle--closed'}`}
      title={data.tabId}
      aria-label={`${opened ? 'Pestaña abierta' : 'Pestaña cerrada'}: ${data.label}, ${time}`}
    >
      <Handle position={data.targetPosition} type="target" />
      <span aria-hidden="true" className="history-tab-lifecycle__icon">
        {opened ? '+' : '\u00d7'}
      </span>
      <span className="history-tab-lifecycle__copy">
        <span>{opened ? 'Nace la pestaña' : 'Se cerró la pestaña'}</span>
        <strong>{data.label}</strong>
        {!opened && data.redirectedToLabel && (
          <small className="text-[8px] text-[#ffb1bf]">Redirige a: {data.redirectedToLabel}</small>
        )}
      </span>
      <time>{time}</time>
      <Handle position={data.sourcePosition} type="source" />
    </div>
  )
}

function HistoryTabGridNodeView({ data }: NodeProps<HistoryTabGridNode>): React.JSX.Element {
  const allPoints = data.segments.flatMap((segment) => segment.points)
  if (allPoints.length === 0) return <div aria-hidden="true" />
  const xs = allPoints.map((point) => point.x)
  const ys = allPoints.map((point) => point.y)
  const minX = Math.min(...xs)
  const maxX = Math.max(...xs)
  const minY = Math.min(...ys)
  const maxY = Math.max(...ys)
  const padding = 8
  const width = Math.max(maxX - minX + padding * 2, data.vertical ? 238 : data.length)
  const height = Math.max(maxY - minY + padding * 2, data.vertical ? data.length : 170)

  return (
    <svg
      aria-hidden="true"
      className="history-tab-grid-svg"
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
    >
      {data.segments.map((segment, segmentIndex) =>
        segment.points.length >= 2 ? (
          <path
            key={segmentIndex}
            d={segment.points.reduce((path, point, pointIndex) => {
              const localX = point.x - minX + padding
              const localY = point.y - minY + padding
              if (pointIndex === 0) return `M ${localX} ${localY}`
              const previous = segment.points[pointIndex - 1]
              const previousX = previous.x - minX + padding
              const previousY = previous.y - minY + padding
              if (data.vertical) {
                const bendY = (previousY + localY) / 2
                return `${path} L ${previousX} ${bendY} L ${localX} ${bendY} L ${localX} ${localY}`
              }
              const bendX = (previousX + localX) / 2
              return `${path} L ${bendX} ${previousY} L ${bendX} ${localY} L ${localX} ${localY}`
            }, '')}
            fill="none"
            vectorEffect="non-scaling-stroke"
          />
        ) : null
      )}
    </svg>
  )
}

function HistoryTabLaneNodeView({ data }: NodeProps<HistoryTabLaneNode>): React.JSX.Element {
  if (data.points.length < 2) return <div aria-hidden="true" />

  const xs = data.points.map((point) => point.x)
  const ys = data.points.map((point) => point.y)
  const minX = Math.min(...xs)
  const maxX = Math.max(...xs)
  const minY = Math.min(...ys)
  const maxY = Math.max(...ys)
  const padding = 22
  const width = Math.max(maxX - minX + padding * 2, 44)
  const height = Math.max(maxY - minY + padding * 2, 44)
  const localPoints = data.points.map((point) => ({
    x: point.x - minX + padding,
    y: point.y - minY + padding
  }))

  let path = `M ${localPoints[0].x} ${localPoints[0].y}`
  for (let index = 1; index < localPoints.length; index += 1) {
    const previous = localPoints[index - 1]
    const next = localPoints[index]
    if (Math.abs(next.x - previous.x) < 1) {
      path += ` L ${next.x} ${next.y}`
    } else if (Math.abs(next.y - previous.y) < 1) {
      path += ` L ${next.x} ${next.y}`
    } else if (data.vertical) {
      const bendY = (previous.y + next.y) / 2
      path += ` L ${previous.x} ${bendY} L ${next.x} ${bendY} L ${next.x} ${next.y}`
    } else {
      const bendX = (previous.x + next.x) / 2
      path += ` L ${bendX} ${previous.y} L ${bendX} ${next.y} L ${next.x} ${next.y}`
    }
  }

  const first = localPoints[0]
  const last = localPoints.at(-1)

  return (
    <svg
      aria-label="Ruta de vida de la pestaña"
      className="history-tab-lane-svg"
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
    >
      <path
        d={path}
        fill="none"
        stroke="#72d8ff"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="3"
      />
      {data.opened && (
        <circle cx={first.x} cy={first.y} r="7" fill="#183633" stroke="#72d8b7" strokeWidth="3" />
      )}
      {data.closed && last && (
        <circle cx={last.x} cy={last.y} r="7" fill="#39232b" stroke="#e58ba0" strokeWidth="3" />
      )}
    </svg>
  )
}

const historyNodeTypes = {
  'history-event': HistoryFlowEventNode,
  'history-day': HistoryFlowDayNode,
  'history-session-boundary': HistorySessionBoundaryNodeView,
  'history-tab-lifecycle': HistoryTabLifecycleNodeView,
  'history-tab-lane': HistoryTabLaneNodeView,
  'history-tab-grid': HistoryTabGridNodeView
}

const timelineDirections: { value: TimelineDirection; label: string }[] = [
  { value: 'TB', label: 'Arriba hacia abajo' },
  { value: 'BT', label: 'Abajo hacia arriba' },
  { value: 'LR', label: 'Izquierda a derecha' },
  { value: 'RL', label: 'Derecha a izquierda' }
]

function isTimelineDirection(value: string): value is TimelineDirection {
  return timelineDirections.some((direction) => direction.value === value)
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
          className="m-0 h-4 w-4 cursor-pointer accent-[#8ab4f8] disabled:cursor-not-allowed disabled:opacity-40"
          disabled={visit.canDelete === false}
          onChange={(event) => onSelect(visit.id, event.currentTarget.checked)}
          title={visit.canDelete === false ? 'El historial remoto no se puede eliminar desde aquí.' : undefined}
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
          {visit.deviceName ? `${visit.domain} · ${visit.deviceName}` : visit.domain}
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
          {visit.canDelete !== false && (
            <button
              className="flex w-full items-center gap-[9px] rounded-md border-0 bg-transparent px-2.5 py-[9px] text-left text-xs text-[#ff9a9a] hover:bg-[#383c47]"
              onClick={() => onDelete(visit.id)}
              type="button"
            >
              <Trash2 size={15} />
              Quitar del historial
            </button>
          )}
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
  const [flowDirection, setFlowDirection] = useState<TimelineDirection>('TB')
  const [timelineEvents, setTimelineEvents] = useState<BrowserActivityEvent[]>([])
  const [devices, setDevices] = useState<BrowserDevice[]>([])
  const [deviceId, setDeviceId] = useState('')
  const [localDeviceId, setLocalDeviceId] = useState('')
  const [listDeviceIds, setListDeviceIds] = useState<string[]>([])
  const [listDeviceStatuses, setListDeviceStatuses] = useState<BrowserHistoryDeviceStatus[]>([])
  const [listNavigationSyncStatus, setListNavigationSyncStatus] =
    useState<BrowserHistoryNavigationSyncStatus | null>(null)
  const [listCheckedAt, setListCheckedAt] = useState<number | null>(null)
  const [listRefreshVersion, setListRefreshVersion] = useState(0)
  const [syncError, setSyncError] = useState('')

  const refresh = useCallback(() => {
    setOffset(0)
    setLoading(true)
    setRefreshVersion((version) => version + 1)
  }, [])

  const refreshList = useCallback(() => {
    setOffset(0)
    setLoading(true)
    setListRefreshVersion((version) => version + 1)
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
      .getListPage({ query, offset, limit: pageSize }, listDeviceIds)
      .then((page) => {
        if (cancelled) return
        setError(page.syncError ?? '')
        setListDeviceStatuses(page.deviceStatuses)
        setListNavigationSyncStatus(page.navigationSyncStatus ?? null)
        setListCheckedAt(page.checkedAt)
        setVisits((current) => (offset === 0 ? page.visits : [...current, ...page.visits]))
        setHasMore(page.hasMore)
      })
      .catch((cause: unknown) => {
        if (cancelled) return
        setVisits([])
        setHasMore(false)
        setListDeviceStatuses([])
        setListNavigationSyncStatus(null)
        setListCheckedAt(null)
        setError(cause instanceof Error ? cause.message : 'No se pudo cargar el historial.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [listDeviceIds, listRefreshVersion, offset, query, refreshVersion])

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
        setSyncError(result.syncError ?? '')
        setLocalDeviceId(result.localDeviceId)
        setDeviceId((current) => current || result.deviceId)
        setListDeviceIds((current) => {
          const available = new Set([
            result.localDeviceId,
            ...result.devices.map((device) => device.id)
          ])
          const selected = current.filter((id) => available.has(id))
          return selected.length ? selected : [result.localDeviceId]
        })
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

  const openVisit = useCallback((url: string, disposition: 'current' | 'new'): void => {
    void window.browserHistory.open(url, disposition).catch((cause: unknown) => {
      setError(cause instanceof Error ? cause.message : 'No se pudo abrir la página.')
    })
  }, [])

  const groups = useMemo(() => groupVisits(visits, new Date()), [visits])
  const orderedTimeline = useMemo(
    () =>
      [...timelineEvents].sort((a, b) => {
        if (a.sessionId === b.sessionId) {
          if (a.type === 'session_started' && b.type !== 'session_started') return -1
          if (b.type === 'session_started' && a.type !== 'session_started') return 1
        }
        return a.occurredAt - b.occurredAt || a.id.localeCompare(b.id)
      }),
    [timelineEvents]
  )
  const visibleTimeline = useMemo(() => orderedTimeline.slice(-200), [orderedTimeline])
  const timelineGraph = useMemo(() => {
    const laneMeta = new Map<string, { sortOrder: number; title: string; firstSeen: number }>()
    const activeTabsBySession = new Map<string, string[]>()
    const laneAtEvent = new Map<string, number>()
    const eventPositionY = new Map<string, number>()
    const eventPositionX = new Map<string, number>()
    const laneIndexAtEvent = new Map<string, number>()
    const laneCountAtEvent = new Map<string, number>()
    const sessionEndedAt = new Map<string, number>()
    const gridBoundaryAtEvent = new Map<string, { pair: string; x: number; y: number }[]>()

    for (const event of visibleTimeline) {
      if (event.type === 'session_ended') {
        const endedAt = sessionEndedAt.get(event.sessionId)
        if (endedAt === undefined || event.occurredAt > endedAt) {
          sessionEndedAt.set(event.sessionId, event.occurredAt)
        }
      }
    }

    const usableTimeline = visibleTimeline.filter((event) => {
      const endedAt = sessionEndedAt.get(event.sessionId)
      return endedAt === undefined || event.occurredAt <= endedAt
    })
    const startupOpenIds = new Set<string>()
    for (let eventIndex = 0; eventIndex < usableTimeline.length; eventIndex += 1) {
      const event = usableTimeline[eventIndex]
      if (event.type !== 'session_started') continue
      for (let nextIndex = eventIndex + 1; nextIndex < usableTimeline.length; nextIndex += 1) {
        const nextEvent = usableTimeline[nextIndex]
        if (nextEvent.sessionId !== event.sessionId || nextEvent.type !== 'tab_opened') {
          break
        }
        if (nextEvent.type === 'tab_opened') startupOpenIds.add(nextEvent.id)
      }
    }
    const closeRedirectTargets = new Map<string, BrowserActivityEvent>()
    usableTimeline.forEach((event, eventIndex) => {
      if (event.type !== 'tab_closed') return
      const redirectedEvent = usableTimeline
        .slice(eventIndex + 1)
        .find(
          (candidate) =>
            candidate.tabId !== null &&
            candidate.tabId !== event.tabId &&
            candidate.type === 'tab_activated'
        )
      if (redirectedEvent) {
        closeRedirectTargets.set(event.id, redirectedEvent)
      }
    })

    usableTimeline.forEach((event, firstSeen) => {
      if (!event.tabId || isSessionBoundaryEvent(event)) return
      const tabId = event.tabId
      const activeTabs = activeTabsBySession.get(event.sessionId) ?? []
      activeTabsBySession.set(event.sessionId, activeTabs)
      const current = laneMeta.get(tabId)
      if (!current) {
        laneMeta.set(tabId, {
          sortOrder: event.tabSortOrder ?? 1_000_000 + firstSeen,
          title: event.tabTitle ?? `Pestaña ${tabId.slice(0, 8)}`,
          firstSeen
        })
      } else {
        if (event.tabSortOrder !== null) {
          current.sortOrder = event.tabSortOrder
        }
        if (event.tabTitle) current.title = event.tabTitle
      }

      if (event.type === 'tab_opened' && !activeTabs.includes(tabId)) {
        activeTabs.push(tabId)
        activeTabs.sort((tabIdA, tabIdB) => {
          const metaA = laneMeta.get(tabIdA)
          const metaB = laneMeta.get(tabIdB)
          return (metaA?.sortOrder ?? 1_000_000) - (metaB?.sortOrder ?? 1_000_000)
        })
      } else if (event.type === 'tab_reordered') {
        if (!activeTabs.includes(tabId)) activeTabs.push(tabId)
        activeTabs.sort((tabIdA, tabIdB) => {
          const metaA = laneMeta.get(tabIdA)
          const metaB = laneMeta.get(tabIdB)
          return (metaA?.sortOrder ?? 1_000_000) - (metaB?.sortOrder ?? 1_000_000)
        })
      } else if (event.type !== 'tab_closed' && event.tabId && !activeTabs.includes(tabId)) {
        activeTabs.push(tabId)
      }

      const laneIndex = activeTabs.indexOf(tabId)
      const centeredLaneIndex = laneIndex >= 0 ? laneIndex : 0
      const laneCenterX = 119 + centeredLaneIndex * 290
      laneAtEvent.set(event.id, laneCenterX)
      laneIndexAtEvent.set(event.id, laneIndex >= 0 ? laneIndex : 0)
      laneCountAtEvent.set(event.id, activeTabs.length)
      if (event.type === 'tab_closed') {
        const closedIndex = activeTabs.indexOf(tabId)
        if (closedIndex >= 0) activeTabs.splice(closedIndex, 1)
      }
      const boundaries: { pair: string; x: number; y: number }[] = []
      for (let activeIndex = 1; activeIndex < activeTabs.length; activeIndex += 1) {
        const leftTabId = activeTabs[activeIndex - 1]
        const rightTabId = activeTabs[activeIndex]
        const pair = [leftTabId, rightTabId].sort().join('::')
        const activeCount = activeTabs.length
        const leftCenter = 119 + (activeIndex - 1 - (activeCount - 1) / 2) * 290
        const rightCenter = 119 + (activeIndex - (activeCount - 1) / 2) * 290
        const leftHorizontal = 95 + (activeIndex - 1 - (activeCount - 1) / 2) * 190
        const rightHorizontal = 95 + (activeIndex - (activeCount - 1) / 2) * 190
        boundaries.push({
          pair,
          x: (leftCenter + rightCenter) / 2,
          y: (leftHorizontal + rightHorizontal) / 2
        })
      }
      gridBoundaryAtEvent.set(event.id, boundaries)
    })
    const orderedLaneIds = [...laneMeta.entries()]
      .sort(
        ([tabIdA, metaA], [tabIdB, metaB]) =>
          metaA.sortOrder - metaB.sortOrder ||
          metaA.firstSeen - metaB.firstSeen ||
          tabIdA.localeCompare(tabIdB)
      )
      .map(([tabId]) => tabId)
    const stableLaneCount = Math.max(orderedLaneIds.length, 1)
    const stableLaneCanvasCenterX =
      15 + (Math.max(stableLaneCount * 290 - 20, 260) / 2)
    const stableLaneCanvasCenterY =
      15 + (Math.max(stableLaneCount * 190 - 20, 170) / 2)
    for (const event of usableTimeline) {
      if (!event.tabId || isSessionBoundaryEvent(event)) continue
      const laneIndex = orderedLaneIds.indexOf(event.tabId)
      const stableLaneIndex = laneIndex >= 0 ? laneIndex : 0
      const centeredLaneIndex = stableLaneIndex - (stableLaneCount - 1) / 2
      laneAtEvent.set(event.id, stableLaneCanvasCenterX + centeredLaneIndex * 290)
      laneIndexAtEvent.set(event.id, stableLaneIndex)
      laneCountAtEvent.set(event.id, stableLaneCount)
    }
    if (stableLaneCount > 1) {
      const stableBoundaries: { pair: string; x: number; y: number }[] = []
      for (let laneIndex = 1; laneIndex < stableLaneCount; laneIndex += 1) {
        const leftLaneIndex = laneIndex - 1
        const rightLaneIndex = laneIndex
        const leftTabId = orderedLaneIds[leftLaneIndex] ?? ''
        const rightTabId = orderedLaneIds[rightLaneIndex] ?? ''
        const pair = [leftTabId, rightTabId].sort().join('::')
        const leftCenteredLaneIndex = leftLaneIndex - (stableLaneCount - 1) / 2
        const rightCenteredLaneIndex = rightLaneIndex - (stableLaneCount - 1) / 2
        const leftX = stableLaneCanvasCenterX + leftCenteredLaneIndex * 290
        const rightX = stableLaneCanvasCenterX + rightCenteredLaneIndex * 290
        const leftY = stableLaneCanvasCenterY + leftCenteredLaneIndex * 190
        const rightY = stableLaneCanvasCenterY + rightCenteredLaneIndex * 190
        stableBoundaries.push({
          pair,
          x: (leftX + rightX) / 2,
          y: (leftY + rightY) / 2
        })
      }
      for (const event of usableTimeline) {
        if (isSessionBoundaryEvent(event)) continue
        gridBoundaryAtEvent.set(event.id, stableBoundaries)
      }
    }

    const eventsByDay = new Map<string, BrowserActivityEvent[]>()
    for (const event of visibleTimeline) {
      const date = new Date(event.occurredAt)
      const dayId = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`
      const dayEvents = eventsByDay.get(dayId) ?? []
      dayEvents.push(event)
      eventsByDay.set(dayId, dayEvents)
    }
    for (const dayEvents of eventsByDay.values()) {
      dayEvents.sort((a, b) => {
        if (a.sessionId === b.sessionId) {
          if (a.type === 'session_started' && b.type !== 'session_started') return -1
          if (b.type === 'session_started' && a.type !== 'session_started') return 1
          if (startupOpenIds.has(a.id) && !startupOpenIds.has(b.id)) return -1
          if (startupOpenIds.has(b.id) && !startupOpenIds.has(a.id)) return 1
        }
        return a.occurredAt - b.occurredAt || a.id.localeCompare(b.id)
      })
    }

    const vertical = flowDirection === 'TB' || flowDirection === 'BT'
    const reverse = flowDirection === 'BT' || flowDirection === 'RL'
    const sourcePosition = vertical
      ? reverse
        ? Position.Top
        : Position.Bottom
      : reverse
        ? Position.Left
        : Position.Right
    const targetPosition = vertical
      ? reverse
        ? Position.Bottom
        : Position.Top
      : reverse
        ? Position.Right
        : Position.Left
    const laneCount = Math.max(orderedLaneIds.length, 1)
    const eventWidth = 238
    const eventHeight = 160
    const nodes: TimelineNode[] = []
    let mainOffset = 0

    for (const [dayId, dayEvents] of eventsByDay) {
      const dayDate = new Date(dayEvents[0].occurredAt)
      const dayLabel = new Intl.DateTimeFormat(undefined, {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric'
      }).format(dayDate)
      const headerWidth = vertical ? Math.max(laneCount * 290 - 20, 260) : 240
      const headerHeight = vertical ? 42 : Math.max(laneCount * 190 - 20, 170)

      nodes.push({
        id: `day:${dayId}`,
        type: 'history-day',
        position: vertical
          ? { x: 15, y: reverse ? -mainOffset - headerHeight : mainOffset }
          : { x: reverse ? -mainOffset - headerWidth : mainOffset, y: 15 },
        style: { width: headerWidth, height: headerHeight },
        data: { label: dayLabel }
      })

      const headerSpace = vertical ? 60 : 280
      const eventStep = vertical ? 132 : 260
      const displayIndexByEventId = new Map<string, number>()
      let displayCursor = 0
      for (let eventIndex = 0; eventIndex < dayEvents.length; eventIndex += 1) {
        const event = dayEvents[eventIndex]
        if (startupOpenIds.has(event.id)) continue
        displayIndexByEventId.set(event.id, displayCursor)
        if (event.type === 'session_started') {
          displayCursor += 1
          const startupRow = displayCursor
          for (let nextIndex = eventIndex + 1; nextIndex < dayEvents.length; nextIndex += 1) {
            const nextEvent = dayEvents[nextIndex]
            if (nextEvent.sessionId !== event.sessionId || nextEvent.type !== 'tab_opened') {
              break
            }
            displayIndexByEventId.set(nextEvent.id, startupRow)
          }
          displayCursor = startupRow + 1
        }
        displayCursor = Math.max(displayCursor, (displayIndexByEventId.get(event.id) ?? 0) + 1)
      }
      const displayCount = displayCursor
      dayEvents.forEach((event, index) => {
        const timelineIndex = displayIndexByEventId.get(event.id) ?? index
        const timeOffset = mainOffset + headerSpace + timelineIndex * eventStep
        if (isSessionBoundaryEvent(event)) {
          const boundaryWidth = vertical ? headerWidth : 36
          const boundaryHeight = vertical ? 36 : headerHeight
          nodes.push({
            id: event.id,
            type: 'history-session-boundary',
            position: vertical
              ? { x: 15, y: reverse ? -timeOffset - boundaryHeight : timeOffset }
              : { x: reverse ? -timeOffset - boundaryWidth : timeOffset, y: 15 },
            style: { width: boundaryWidth, height: boundaryHeight },
            data: { event, vertical }
          })
          return
        }
        const laneCenterX = event.tabId ? laneAtEvent.get(event.id) : undefined
        const laneIndex = laneIndexAtEvent.get(event.id) ?? 0
        const laneCount = laneCountAtEvent.get(event.id) ?? 1
        const laneCanvasCenterY =
          15 + (Math.max(laneCount * 190 - 20, 170) / 2)
        const laneCenterY =
          laneCanvasCenterY + (laneIndex - (laneCount - 1) / 2) * 190
        if (event.type === 'tab_opened' || event.type === 'tab_closed') {
          const lifecycleWidth = vertical ? 238 : 180
          const lifecycleHeight = 44
          const lifecyclePosition = vertical
            ? {
                x: (laneCenterX ?? 119) - lifecycleWidth / 2,
                y: reverse ? -timeOffset - lifecycleHeight : timeOffset
              }
            : {
                x: reverse ? -timeOffset - lifecycleWidth : timeOffset,
                y: laneCenterY - lifecycleHeight / 2
              }
          eventPositionY.set(event.id, lifecyclePosition.y)
          eventPositionX.set(event.id, lifecyclePosition.x + lifecycleWidth / 2)
          nodes.push({
            id: event.id,
            type: 'history-tab-lifecycle',
            position: lifecyclePosition,
            style: { width: lifecycleWidth, height: lifecycleHeight, zIndex: 30 },
            data: {
              event,
              label:
                event.tabTitle ??
                laneMeta.get(event.tabId ?? '')?.title ??
                `Pestaña ${event.tabId?.slice(0, 8) ?? ''}`,
              tabId: event.tabId ?? '',
              state: event.type === 'tab_opened' ? 'opened' : 'closed',
              redirectedToLabel:
                event.type === 'tab_closed'
                  ? (laneMeta.get(closeRedirectTargets.get(event.id)?.tabId ?? '')?.title ??
                    closeRedirectTargets.get(event.id)?.tabId?.slice(0, 8))
                  : undefined,
              sourcePosition,
              targetPosition
            }
          })
          return
        }
        const eventNodePosition = vertical
          ? {
              x: laneCenterX ? laneCenterX - eventWidth / 2 : 30,
              y: reverse ? -timeOffset - eventHeight : timeOffset
            }
          : {
              x: reverse ? -timeOffset - eventWidth : timeOffset,
              y: laneCenterY - 80
            }
        eventPositionY.set(event.id, eventNodePosition.y)
        eventPositionX.set(event.id, eventNodePosition.x + eventWidth / 2)
        nodes.push({
          id: event.id,
          type: 'history-event',
          position: eventNodePosition,
          style: { width: eventWidth },
          data: {
            event,
            onOpen: (url) => openVisit(url, 'current'),
            sourcePosition,
            targetPosition
          },
          sourcePosition,
          targetPosition
        })
      })

      mainOffset += headerSpace + displayCount * eventStep + 28
    }

    if (laneCount > 1) {
      const segmentsByPair = new Map<string, { x: number; y: number }[]>()
      for (const event of usableTimeline) {
        if (!eventPositionY.has(event.id) || isSessionBoundaryEvent(event)) continue
        const eventY =
          (eventPositionY.get(event.id) ?? 0) +
          (event.type === 'tab_opened' || event.type === 'tab_closed' ? 22 : 80)
        const boundariesForEvent = [
          ...(gridBoundaryAtEvent.get(`${event.id}:before-close`) ?? []),
          ...(gridBoundaryAtEvent.get(event.id) ?? [])
        ]
        for (const boundary of boundariesForEvent) {
          const point = vertical
            ? { x: boundary.x, y: eventY }
            : { x: eventPositionX.get(event.id) ?? 0, y: boundary.y }
          const points = segmentsByPair.get(boundary.pair) ?? []
          const previous = points.at(-1)
          if (
            !previous ||
            Math.abs(previous.x - point.x) >= 1 ||
            Math.abs(previous.y - point.y) >= 1
          ) {
            points.push(point)
          }
          segmentsByPair.set(boundary.pair, points)
        }
      }
      const segments = [...segmentsByPair.values()]
        .filter((points) => points.length >= 2)
        .map((points) => ({ points }))
      if (segments.length > 0) {
        const allPoints = segments.flatMap((segment) => segment.points)
        const xs = allPoints.map((point) => point.x)
        const ys = allPoints.map((point) => point.y)
        const minX = Math.min(...xs)
        const maxX = Math.max(...xs)
        const minY = Math.min(...ys)
        const maxY = Math.max(...ys)
        nodes.push({
          id: 'tab-grid',
          type: 'history-tab-grid',
          position: { x: minX - 8, y: minY - 8 },
          style: {
            width: Math.max(maxX - minX + 16, 238),
            height: Math.max(maxY - minY + 16, 44),
            zIndex: 5,
            pointerEvents: 'none'
          },
          data: { vertical, length: mainOffset, count: laneCount, segments }
        })
      }
    }

    orderedLaneIds.forEach((tabId) => {
      const tabEvents = usableTimeline.filter(
        (event) =>
          event.tabId === tabId && eventPositionX.has(event.id) && eventPositionY.has(event.id)
      )
      const points = tabEvents
        .map((event) => ({
          x: eventPositionX.get(event.id) ?? 119,
          y:
            (eventPositionY.get(event.id) ?? 0) +
            (event.type === 'tab_opened' || event.type === 'tab_closed' ? 22 : 80)
        }))
        .filter(
          (point, index, all) =>
            index === 0 ||
            Math.abs(point.x - all[index - 1].x) >= 1 ||
            Math.abs(point.y - all[index - 1].y) >= 1
        )
      if (points.length < 2) return

      const xs = points.map((point) => point.x)
      const ys = points.map((point) => point.y)
      const minX = Math.min(...xs)
      const maxX = Math.max(...xs)
      const minY = Math.min(...ys)
      const maxY = Math.max(...ys)
      if (Math.abs(maxX - minX) < 1) return
      const padding = 22
      const opened = tabEvents.some((event) => event.type === 'tab_opened')
      const closed = tabEvents.some((event) => event.type === 'tab_closed')

      nodes.push({
        id: `tab-lane:${tabId}`,
        type: 'history-tab-lane',
        position: { x: minX - padding, y: minY - padding },
        style: {
          width: Math.max(maxX - minX + padding * 2, 44),
          height: Math.max(maxY - minY + padding * 2, 44),
          zIndex: 10
        },
        data: { points, opened, closed, vertical }
      })
    })

    const edges: Edge[] = []
    closeRedirectTargets.forEach((targetEvent, closeEventId) => {
      edges.push({
        id: `${closeEventId}->${targetEvent.id}:redirect`,
        source: closeEventId,
        target: targetEvent.id,
        type: 'smoothstep',
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: '#ff8da1'
        },
        style: {
          stroke: '#ff8da1',
          strokeWidth: 2.5,
          strokeDasharray: '7 5'
        },
        zIndex: 40
      })
    })
    const drawableTimeline = usableTimeline.filter(
      (event) =>
        !isSessionBoundaryEvent(event) &&
        event.type !== 'tab_opened' &&
        event.type !== 'tab_closed'
    )
    for (let index = 1; index < drawableTimeline.length; index += 1) {
      const event = drawableTimeline[index]
      const previousEvent = drawableTimeline[index - 1]
      if (isSessionBoundaryEvent(previousEvent) || isSessionBoundaryEvent(event)) continue
      const sameTab =
        previousEvent.tabId === event.tabId &&
        (event.tabId !== null || previousEvent.sessionId === event.sessionId)
      const previousIndex = usableTimeline.indexOf(previousEvent)
      const currentIndex = usableTimeline.indexOf(event)
      const isAutomaticEvent =
        event.type === 'navigation' && event.navigationSource === 'automatic'
      const isManualNavigationEvent =
        event.type === 'navigation' && event.navigationSource === 'manual'
      const containsAutomaticEvent = usableTimeline
        .slice(previousIndex + 1, currentIndex)
        .some(
          (betweenEvent) =>
            betweenEvent.type === 'navigation' &&
            betweenEvent.navigationSource === 'automatic'
        )
      const automatic = isAutomaticEvent || (sameTab && containsAutomaticEvent)
      const manualSameTab =
        sameTab ||
        (isManualNavigationEvent &&
          previousEvent.tabId !== null &&
          previousEvent.tabId === event.tabId)
      const tabSwitch = event.type === 'tab_activated' && !sameTab
      edges.push({
        id: `${previousEvent.id}->${event.id}`,
        source: previousEvent.id,
        target: event.id,
        type: sameTab ? 'straight' : 'default',
        ...(event.type === 'tab_activated'
          ? {
              label: 'Cambio a otra pestaña',
              labelStyle: {
                fill: '#c7d9f5',
                fontSize: 9,
                fontWeight: 600
              },
              labelBgStyle: {
                fill: '#1b2029',
                fillOpacity: 0.95
              },
              labelBgPadding: [6, 3] as [number, number],
              labelBgBorderRadius: 6
            }
          : {}),
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: automatic
            ? '#ff9f43'
            : manualSameTab
              ? '#72a9ff'
              : tabSwitch
                ? '#c39bff'
                : '#72a9ff'
        },
        style: {
          stroke: automatic
            ? '#ff9f43'
            : manualSameTab
              ? '#72a9ff'
              : tabSwitch
                ? '#c39bff'
                : '#72a9ff',
          strokeWidth: 2,
          ...(automatic
            ? { strokeDasharray: '2 6' }
            : manualSameTab
              ? {}
              : tabSwitch
                ? { strokeDasharray: '5 4' }
                : {})
        }
      })
    }
    return { nodes, edges }
  }, [flowDirection, openVisit, visibleTimeline])

  const setVisitSelected = (id: string, checked: boolean): void => {
    setSelectedIds((current) => {
      const next = new Set(current)
      if (checked) next.add(id)
      else next.delete(id)
      return next
    })
  }

  const toggleListDevice = (id: string, checked: boolean): void => {
    let next: string[]
    if (checked) {
      if (listDeviceIds.includes(id)) return
      if (listDeviceIds.length >= 2) {
        setNotice('Puedes combinar como máximo dos dispositivos.')
        return
      }
      next = [...listDeviceIds, id]
    } else {
      next = listDeviceIds.filter((selectedId) => selectedId !== id)
    }
    setNotice('')
    setSelectedIds(new Set())
    setVisits([])
    setListDeviceStatuses([])
    setListNavigationSyncStatus(null)
    setListCheckedAt(null)
    setOffset(0)
    setLoading(true)
    setListDeviceIds(next.length ? next : localDeviceId ? [localDeviceId] : [])
  }

  const listDeviceOptions = useMemo(
    () => [
      ...(localDeviceId ? [{ id: localDeviceId, name: 'Este dispositivo' }] : []),
      ...devices
        .filter((device) => device.id !== localDeviceId)
        .map(({ id, name }) => ({ id, name }))
    ],
    [devices, localDeviceId]
  )
  const listOnlyLocalDevice =
    listDeviceIds.length === 1 && listDeviceIds[0] === localDeviceId
  const hasRemoteListDevice = listDeviceIds.some((id) => id !== localDeviceId)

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

  const copyUrl = (url: string): void => {
    void window.browserHistory
      .copyUrl(url)
      .then(() => setNotice('Se copió el enlace.'))
      .catch((cause: unknown) => {
        setError(cause instanceof Error ? cause.message : 'No se pudo copiar el enlace.')
      })
  }

  const copySyncError = (): void => {
    void window.browserHistory
      .copyText(syncError)
      .then(() => setNotice('Se copió el origen del error.'))
      .catch((cause: unknown) => {
        setError(cause instanceof Error ? cause.message : 'No se pudo copiar el error.')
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
        <div className="mx-auto flex min-h-[78px] w-[min(calc(100%_-_48px),820px)] items-center justify-between gap-6 max-[640px]:w-[calc(100%_-_28px)] max-[640px]:gap-3 max-[640px]:py-3">
          <div>
            <h1 className="text-[22px] font-semibold tracking-[-0.035em]">Historial</h1>
            <p className="mt-1 text-[11px] text-[#a4a8b3]">
              Busca y administra las páginas que visitaste.
            </p>
          </div>
          <label className="flex h-9 w-[min(360px,54%)] items-center gap-2 rounded-lg border border-[#383b45] bg-[#20232a] px-3 text-[#a9adba] focus-within:border-[#8ab4f8] focus-within:shadow-[0_0_0_2px_rgb(138_180_248_/_18%)] max-[640px]:w-[55%]">
            <Search aria-hidden="true" size={16} />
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
      <section className="mx-auto w-[min(calc(100%_-_48px),1280px)] pb-16 pt-3 max-[640px]:w-[calc(100%_-_28px)]">
        <div className="mb-2 flex min-h-9 items-center justify-between gap-3 text-[11px] text-[#a9adba] max-[640px]:flex-col max-[640px]:items-start">
          <span>
            {selectedIds.size ? `${selectedIds.size} seleccionadas` : `${visits.length} visitas`}
          </span>
          <div className="flex items-center gap-1.5 max-[640px]:flex-wrap">
            <div className="inline-flex rounded-lg border border-[#393d47] bg-[#20232a] p-0.5">
              <button
                aria-pressed={viewMode === 'list'}
                className={`rounded-md px-2.5 py-1 ${viewMode === 'list' ? 'bg-[#383c47] text-white' : 'text-[#b7bac4] hover:text-white'}`}
                onClick={() => setViewMode('list')}
                type="button"
              >
                Lista
              </button>
              <button
                aria-pressed={viewMode === 'timeline'}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 ${viewMode === 'timeline' ? 'bg-[#383c47] text-white' : 'text-[#b7bac4] hover:text-white'}`}
                onClick={() => setViewMode('timeline')}
                type="button"
              >
                <Activity size={14} />
                Línea de tiempo
              </button>
            </div>
            {selectedIds.size > 0 && (
              <button
                className="inline-flex min-h-8 items-center justify-center gap-1.5 rounded-lg border border-[#393d47] bg-[#20232a] px-2.5 text-[11px] text-[#e3e5eb] hover:bg-[#2b2e37]"
                onClick={() => void deleteVisits([...selectedIds])}
                type="button"
              >
                <Trash2 size={14} />
                Eliminar seleccionadas
              </button>
            )}
            <button
              className="inline-flex min-h-8 items-center justify-center gap-1.5 rounded-lg border border-[#393d47] bg-[#20232a] px-2.5 text-[11px] text-[#e3e5eb] hover:bg-[#2b2e37]"
              disabled={viewMode === 'list' && hasRemoteListDevice}
              onClick={clearHistory}
              title={
                viewMode === 'list' && hasRemoteListDevice
                  ? 'Borra el historial de este dispositivo; cambia la selección a este dispositivo para usar esta acción.'
                  : undefined
              }
              type="button"
            >
              <Trash2 size={14} />
              Borrar datos de navegación
            </button>
          </div>
        </div>

        {viewMode === 'list' && (
          <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-[#292c34] bg-[#191b21] px-3 py-2 text-[11px] text-[#c7cad3]">
            <span>Mezclar historial de hasta dos dispositivos:</span>
            <details className="relative">
              <summary className="cursor-pointer rounded-md border border-[#393d47] bg-[#20232a] px-2.5 py-1.5 text-white">
                Dispositivos ({listDeviceIds.length}/2)
              </summary>
              <div className="absolute left-0 top-8 z-[4] min-w-[220px] rounded-lg border border-[#393d47] bg-[#20232a] p-2 shadow-xl">
                {listDeviceOptions.map((device) => (
                  <label
                    className="flex cursor-pointer items-center gap-2 rounded px-2 py-2 hover:bg-[#2b2e37]"
                    key={device.id}
                  >
                    <input
                      checked={listDeviceIds.includes(device.id)}
                      className="h-4 w-4 accent-[#8ab4f8]"
                      onChange={(event) =>
                        toggleListDevice(device.id, event.currentTarget.checked)
                      }
                      type="checkbox"
                    />
                    <span className="truncate">{device.name}</span>
                  </label>
                ))}
                {listDeviceOptions.length === 0 && (
                  <p className="px-2 py-2 text-[#a9adba]">No hay dispositivos vinculados.</p>
                )}
              </div>
            </details>
            <button
              className="inline-flex items-center gap-1.5 rounded-md border border-[#393d47] bg-[#20232a] px-2.5 py-1.5 text-white hover:bg-[#2b2e37] disabled:cursor-wait disabled:opacity-60"
              disabled={loading}
              onClick={refreshList}
              type="button"
            >
              <RefreshCw className={loading ? 'animate-spin' : ''} size={13} />
              Actualizar
            </button>
            <div aria-live="polite" className="min-w-0 flex-1 text-[#a9adba]" role="status">
              {loading ? (
                <span>
                  {listOnlyLocalDevice
                    ? 'Cargando historial local…'
                    : 'Consultando directamente el servidor…'}
                </span>
              ) : listOnlyLocalDevice ? (
                <span>Historial local: URLs cargadas y fecha de visita.</span>
              ) : listCheckedAt !== null ? (
                <span>
                  Verificado {new Date(listCheckedAt).toLocaleTimeString()}:{' '}
                  {listDeviceStatuses.length
                    ? listDeviceStatuses.map((status) => (
                        <span key={status.deviceId}>
                          {status.deviceName}: {status.eventCount} eventos recibidos,{' '}
                          tipos [{Object.entries(status.eventTypes)
                            .map(([type, count]) => `${type}: ${count}`)
                            .join(', ') || 'ninguno'}],{' '}
                          {status.navigationEventCount} eventos navigation,{' '}
                          {status.navigationCount} navegaciones válidas,{' '}
                          {status.matchingVisitCount} visitas que coinciden con la búsqueda.{' '}
                        </span>
                      ))
                    : 'El servidor no devolvió datos para los dispositivos seleccionados.'}
                </span>
              ) : (
                <span>Aún no se pudo verificar el historial del servidor.</span>
              )}
            </div>
            {listNavigationSyncStatus &&
              listDeviceIds.includes(localDeviceId) &&
              !listOnlyLocalDevice && (
              <p
                className={`w-full ${
                  listNavigationSyncStatus.state === 'error'
                    ? 'text-[#ff9a9a]'
                    : listNavigationSyncStatus.state === 'pending' ||
                        listNavigationSyncStatus.state === 'saved'
                      ? 'text-[#ffcf8a]'
                      : 'text-[#a8c7fa]'
                }`}
                role={listNavigationSyncStatus.state === 'error' ? 'alert' : 'status'}
              >
                {listNavigationSyncStatus.state === 'not_detected'
                  ? 'No se ha detectado una navegación local desde que se inició el navegador.'
                  : listNavigationSyncStatus.state === 'pending'
                    ? `Navegación detectada localmente${getNavigationDomain(listNavigationSyncStatus.url) ? ` (${getNavigationDomain(listNavigationSyncStatus.url)})` : ''}; enviando al servidor…`
                    : listNavigationSyncStatus.state === 'error'
                      ? `Navegación detectada localmente, pero no se pudo guardar: ${listNavigationSyncStatus.message ?? 'Error desconocido.'}`
                      : listNavigationSyncStatus.state === 'saved'
                        ? `El servidor aceptó el envío${getNavigationDomain(listNavigationSyncStatus.url) ? ` de ${getNavigationDomain(listNavigationSyncStatus.url)}` : ''}, pero la consulta aún no encuentra ese evento.`
                        : `Navegación detectada localmente y verificada en la base de datos del servidor a las ${listNavigationSyncStatus.occurredAt ? new Date(listNavigationSyncStatus.occurredAt).toLocaleTimeString() : 'ahora'}.`}
              </p>
            )}
          </div>
        )}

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
          <div className="mb-[14px] flex items-center gap-2 text-xs text-[#ffcf8a]" role="status">
            <p className="min-w-0 flex-1">
              El historial de este dispositivo sigue disponible localmente. {syncError}
            </p>
            <button
              className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-[#594d36] bg-[#2b281f] px-2.5 py-1.5 text-[#ffdda1] hover:bg-[#393221]"
              onClick={copySyncError}
              type="button"
            >
              <Copy size={13} />
              Copiar error
            </button>
          </div>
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
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-[#292c34] bg-[#191b21] px-3 py-2">
              <label className="flex items-center gap-2 text-[11px] text-[#d5d8e0]">
                Dispositivo
                <select
                  aria-label="Filtrar línea de tiempo por dispositivo"
                  className="max-w-[220px] rounded-md border border-[#393d47] bg-[#20232a] px-2 py-1 text-[11px] text-white"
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
              <label className="flex items-center gap-2 text-[11px] text-[#d5d8e0]">
                Dirección
                <select
                  aria-label="Dirección de la línea de tiempo"
                  className="rounded-md border border-[#393d47] bg-[#20232a] px-2 py-1 text-[11px] text-white"
                  onChange={(event) => {
                    if (isTimelineDirection(event.currentTarget.value)) {
                      setFlowDirection(event.currentTarget.value)
                    }
                  }}
                  value={flowDirection}
                >
                  {timelineDirections.map((direction) => (
                    <option key={direction.value} value={direction.value}>
                      {direction.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <p className="text-[10px] leading-4 text-[#9297a4]">
              Los clics son opcionales. No se guardan teclas, texto, contenido de formularios ni
              texto de los controles.
            </p>
            {visibleTimeline.length === 0 ? (
              <div className="flex min-h-[180px] flex-col items-center justify-center gap-3 text-sm text-[#a9adba]">
                <Activity size={28} />
                <p>No hay actividad registrada en este dispositivo.</p>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#9297a4]">
                  <span>
                    Carriles por pestaña ·{' '}
                    {timelineDirections.find((direction) => direction.value === flowDirection)
                      ?.label ?? 'Arriba hacia abajo'}
                  </span>
                  <div className="flex items-center gap-4">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-0.5 w-4 bg-[#72a9ff]" />
                      Misma pestaña
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-0.5 w-4 border-t-2 border-dashed border-[#c39bff]" />
                      Cambio de pestaña
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-0.5 w-4 bg-[#ff9f43]" />
                      Cambio interno automático
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="history-legend-dot history-legend-dot--opened" />
                      Apertura
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="history-legend-dot history-legend-dot--closed" />
                      Cierre
                    </span>
                  </div>
                </div>
                {orderedTimeline.length > visibleTimeline.length && (
                  <p className="text-[10px] text-[#9297a4]">
                    Se muestran los {visibleTimeline.length} eventos más recientes de{' '}
                    {orderedTimeline.length}.
                  </p>
                )}
                <div
                  className="history-flow min-h-[620px] w-full overflow-hidden rounded-xl border border-[#292c34] bg-[#11151c]"
                  style={{ height: 'min(78vh, 1050px)' }}
                >
                  <ReactFlow
                    key={`${deviceId}:${flowDirection}:${visibleTimeline.at(-1)?.id ?? 'empty'}`}
                    edges={timelineGraph.edges}
                    elementsSelectable={false}
                    maxZoom={1.5}
                    minZoom={0.3}
                    nodes={timelineGraph.nodes}
                    nodesConnectable={false}
                    nodesDraggable={false}
                    nodeTypes={historyNodeTypes}
                    onInit={(instance) => {
                      window.requestAnimationFrame(() => {
                        instance.fitView({ padding: 0.08, maxZoom: 1 })
                      })
                    }}
                    panOnDrag
                    zoomOnScroll
                  >
                    <Background
                      color="#303744"
                      gap={24}
                      size={1}
                      variant={BackgroundVariant.Dots}
                    />
                    <Controls showInteractive={false} />
                    <MiniMap
                      maskColor="rgba(13, 16, 22, 0.72)"
                      nodeColor="#68758c"
                      pannable
                      zoomable
                    />
                  </ReactFlow>
                </div>
              </>
            )}
          </div>
        )}

        {!loading && !error && viewMode === 'list' && visits.length === 0 && (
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
