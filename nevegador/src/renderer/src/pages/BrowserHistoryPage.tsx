import { useCallback, useEffect, useMemo, useState } from 'react'
import { Copy, ExternalLink, Globe2, MoreVertical, Search, Trash2 } from 'lucide-react'
import type { BrowserHistoryVisit } from '../../../preload/types'

const pageSize = 100

interface VisitGroup {
  id: string
  title: string
  visits: BrowserHistoryVisit[]
}

function localDayNumber(date: Date): number {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())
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

  const groups = useMemo(() => groupVisits(visits, new Date()), [visits])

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

        {groups.map((group) => (
          <section aria-label={group.title} className="my-[25px] mb-[30px]" key={group.id}>
            <h2 className="mb-2.5 ml-1 text-[15px] font-semibold text-[#e8eaf0]">{group.title}</h2>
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

        {!loading && visits.length === 0 && (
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
