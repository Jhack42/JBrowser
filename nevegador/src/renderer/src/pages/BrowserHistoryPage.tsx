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
import { Activity, Copy, ExternalLink, Globe2, MoreVertical, Search, Trash2 } from 'lucide-react'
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
}

interface HistoryTabLaneNodeData extends Record<string, unknown> {
  vertical: boolean
  opened: boolean
  closed: boolean
  startOffset: number
  endOffset: number
  reverse: boolean
  height?: number
  width?: number
  openingY?: number
  closingY?: number
  startX?: number
  endX?: number
}

type HistoryFlowNode = Node<HistoryFlowNodeData, 'history-event'>
type HistoryDayNode = Node<HistoryDayNodeData, 'history-day'>
type HistorySessionBoundaryNode = Node<HistorySessionBoundaryNodeData, 'history-session-boundary'>
type HistoryTabLifecycleNode = Node<HistoryTabLifecycleNodeData, 'history-tab-lifecycle'>
type HistoryTabLaneNode = Node<HistoryTabLaneNodeData, 'history-tab-lane'>
type TimelineNode =
  | HistoryFlowNode
  | HistoryDayNode
  | HistorySessionBoundaryNode
  | HistoryTabLifecycleNode
  | HistoryTabLaneNode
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
        <strong className="min-w-0 text-[11px] font-semibold leading-4">
          {getActivityLabel(event)}
        </strong>
        <time className="shrink-0 text-[10px] tabular-nums text-[#9ca5b5]">{time}</time>
      </div>
      {event.title && (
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
      <span aria-hidden="true" className="history-tab-lifecycle__icon">
        {opened ? '+' : '\u00d7'}
      </span>
      <span className="history-tab-lifecycle__copy">
        <span>{opened ? 'Nace la pestaña' : 'Se cerró la pestaña'}</span>
        <strong>{data.label}</strong>
      </span>
      <time>{time}</time>
    </div>
  )
}

function HistoryTabLaneNodeView({ data }: NodeProps<HistoryTabLaneNode>): React.JSX.Element {
  if (data.vertical) {
    const height = Math.max(data.height ?? 180, 180)
    const yStart = data.openingY ?? (data.reverse ? height : 0)
    const yEnd = data.closingY ?? (data.reverse ? 0 : height)
    const openingTip = data.reverse ? yStart - 42 : yStart + 42
    const closingTip = data.reverse ? yEnd + 42 : yEnd - 42
    return (
      <svg
        aria-label="Vida de la pestaña"
        className="history-tab-lane-svg"
        width="238"
        height={height}
      >
        {data.opened && (
          <>
            <path
              d={`M 119 ${yStart} L 82 ${openingTip}`}
              fill="none"
              stroke="#72d8ff"
              strokeLinecap="round"
              strokeWidth="3"
            />
            <path
              d={`M 119 ${yStart} L 156 ${openingTip}`}
              fill="none"
              stroke="#72d8ff"
              strokeLinecap="round"
              strokeWidth="3"
            />
            <path
              d={`M 82 ${openingTip} L 82 ${yEnd}`}
              fill="none"
              stroke="#72d8ff"
              strokeLinecap="round"
              strokeWidth="3"
            />
            <path
              d={`M 156 ${openingTip} L 156 ${yEnd}`}
              fill="none"
              stroke="#72d8ff"
              strokeLinecap="round"
              strokeWidth="3"
            />
          </>
        )}
        {!data.opened && (
          <>
            <path
              d={`M 82 0 L 82 ${height}`}
              fill="none"
              stroke="#72d8ff"
              strokeLinecap="round"
              strokeWidth="3"
            />
            <path
              d={`M 156 0 L 156 ${height}`}
              fill="none"
              stroke="#72d8ff"
              strokeLinecap="round"
              strokeWidth="3"
            />
          </>
        )}
        {data.closed && (
          <>
            <path
              d={`M 82 ${closingTip} L 119 ${yEnd}`}
              fill="none"
              stroke="#72d8ff"
              strokeLinecap="round"
              strokeWidth="3"
            />
            <path
              d={`M 156 ${closingTip} L 119 ${yEnd}`}
              fill="none"
              stroke="#72d8ff"
              strokeLinecap="round"
              strokeWidth="3"
            />
          </>
        )}
      </svg>
    )
  }

  const length = Math.max(data.width ?? 180, 180)
  return (
    <svg
      aria-label="Vida de la pestaña"
      className="history-tab-lane-svg"
      width={length}
      height="190"
    >
      <path
        d={`M ${data.reverse ? length : 0} 95 L ${data.reverse ? 0 : length} 95`}
        fill="none"
        stroke="#72d8ff"
        strokeLinecap="round"
        strokeWidth="3"
      />
    </svg>
  )
}

const historyNodeTypes = {
  'history-event': HistoryFlowEventNode,
  'history-day': HistoryFlowDayNode,
  'history-session-boundary': HistorySessionBoundaryNodeView,
  'history-tab-lifecycle': HistoryTabLifecycleNodeView,
  'history-tab-lane': HistoryTabLaneNodeView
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
  const [flowDirection, setFlowDirection] = useState<TimelineDirection>('TB')
  const [timelineEvents, setTimelineEvents] = useState<BrowserActivityEvent[]>([])
  const [devices, setDevices] = useState<BrowserDevice[]>([])
  const [deviceId, setDeviceId] = useState('')
  const [syncError, setSyncError] = useState('')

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
        setSyncError(result.syncError ?? '')
        setDeviceId((current) => current || result.deviceId)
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
      [...timelineEvents].sort((a, b) => a.occurredAt - b.occurredAt || a.id.localeCompare(b.id)),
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
      const centeredLaneIndex = laneIndex >= 0 ? laneIndex - (activeTabs.length - 1) / 2 : 0
      const laneCenterX = 119 + centeredLaneIndex * 290
      laneAtEvent.set(event.id, laneCenterX)
      laneIndexAtEvent.set(event.id, laneIndex >= 0 ? laneIndex : 0)
      laneCountAtEvent.set(event.id, activeTabs.length)
      if (event.type === 'tab_closed') {
        const closedIndex = activeTabs.indexOf(tabId)
        if (closedIndex >= 0) activeTabs.splice(closedIndex, 1)
      }
    })
    const orderedLaneIds = [...laneMeta.entries()]
      .sort(
        ([tabIdA, metaA], [tabIdB, metaB]) =>
          metaA.sortOrder - metaB.sortOrder ||
          metaA.firstSeen - metaB.firstSeen ||
          tabIdA.localeCompare(tabIdB)
      )
      .map(([tabId]) => tabId)
    const eventsByDay = new Map<string, BrowserActivityEvent[]>()
    for (const event of visibleTimeline) {
      const date = new Date(event.occurredAt)
      const dayId = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`
      const dayEvents = eventsByDay.get(dayId) ?? []
      dayEvents.push(event)
      eventsByDay.set(dayId, dayEvents)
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
      const eventStep = vertical ? 168 : 300
      dayEvents.forEach((event, index) => {
        const timeOffset = mainOffset + headerSpace + index * eventStep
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
        const laneCenterY = 95 + (laneIndex - (laneCount - 1) / 2) * 190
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
              state: event.type === 'tab_opened' ? 'opened' : 'closed'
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

      mainOffset += headerSpace + dayEvents.length * eventStep + 28
    }

    orderedLaneIds.forEach((tabId, lane) => {
      const openedEvent = usableTimeline.find(
        (event) => event.tabId === tabId && event.type === 'tab_opened'
      )
      const closedEvent = usableTimeline.find(
        (event) => event.tabId === tabId && event.type === 'tab_closed'
      )
      const startOffset = openedEvent ? (laneAtEvent.get(openedEvent.id) ?? lane) : lane
      const endOffset = closedEvent ? (laneAtEvent.get(closedEvent.id) ?? lane) : lane
      if (vertical) {
        const absoluteOpeningY = openedEvent ? eventPositionY.get(openedEvent.id) : undefined
        const absoluteClosingY = closedEvent ? eventPositionY.get(closedEvent.id) : undefined
        const openingY = absoluteOpeningY ?? 0
        const closingY = absoluteClosingY ?? mainOffset
        const segmentTop = Math.min(openingY, closingY)
        const segmentHeight = Math.max(Math.abs(closingY - openingY), 180)
        const openingCenterX = openedEvent ? laneAtEvent.get(openedEvent.id) : 119 + lane * 290
        const segmentPositionX = (openingCenterX ?? 119) - 119
        nodes.push({
          id: `tab-lane:${tabId}`,
          type: 'history-tab-lane',
          position: {
            x: segmentPositionX,
            y: segmentTop
          },
          style: {
            width: 238,
            height: segmentHeight,
            zIndex: 20
          },
          data: {
            vertical: true,
            opened: Boolean(openedEvent),
            closed: Boolean(closedEvent),
            startOffset,
            endOffset,
            reverse,
            height: segmentHeight,
            openingY: openingY - segmentTop,
            closingY: closingY - segmentTop
          }
        })
      } else {
        const absoluteOpeningX = openedEvent ? eventPositionX.get(openedEvent.id) : undefined
        const absoluteClosingX = closedEvent ? eventPositionX.get(closedEvent.id) : undefined
        const openingX = absoluteOpeningX ?? 0
        const closingX = absoluteClosingX ?? mainOffset
        const segmentLeft = Math.min(openingX, closingX)
        const segmentWidth = Math.max(Math.abs(closingX - openingX), 180)
        nodes.push({
          id: `tab-lane:${tabId}`,
          type: 'history-tab-lane',
          position: {
            x: reverse ? -segmentLeft - segmentWidth : segmentLeft,
            y: lane * 190 + 15
          },
          style: {
            width: segmentWidth,
            height: 190,
            zIndex: 20
          },
          data: {
            vertical: false,
            opened: Boolean(openedEvent),
            closed: Boolean(closedEvent),
            startOffset,
            endOffset,
            reverse,
            width: segmentWidth
          }
        })
      }
    })

    const edges: Edge[] = []
    for (let index = 1; index < usableTimeline.length; index += 1) {
      const event = usableTimeline[index]
      const previousEvent = usableTimeline[index - 1]
      if (isSessionBoundaryEvent(previousEvent) || isSessionBoundaryEvent(event)) continue
      if (
        previousEvent.type === 'tab_opened' ||
        previousEvent.type === 'tab_closed' ||
        event.type === 'tab_opened' ||
        event.type === 'tab_closed'
      )
        continue
      const sameTab =
        previousEvent.tabId === event.tabId &&
        (event.tabId !== null || previousEvent.sessionId === event.sessionId)
      const automatic = event.type === 'navigation' && event.navigationSource === 'automatic'
      edges.push({
        id: `${previousEvent.id}->${event.id}`,
        source: previousEvent.id,
        target: event.id,
        type: sameTab ? 'straight' : 'default',
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: automatic ? '#72d8ff' : sameTab ? '#72a9ff' : '#c39bff'
        },
        style: {
          stroke: automatic ? '#72d8ff' : sameTab ? '#72a9ff' : '#c39bff',
          strokeWidth: 2,
          ...(automatic ? { strokeDasharray: '2 6' } : sameTab ? {} : { strokeDasharray: '5 4' })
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
              onClick={clearHistory}
              type="button"
            >
              <Trash2 size={14} />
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
                      const latest = timelineGraph.nodes.at(-1)
                      if (latest) {
                        instance.setCenter(latest.position.x + 120, latest.position.y + 80, {
                          zoom: 0.85
                        })
                      }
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
