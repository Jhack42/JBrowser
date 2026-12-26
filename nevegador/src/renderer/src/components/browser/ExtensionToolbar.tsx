import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Pin, PinOff, Puzzle, Settings, ShieldCheck } from 'lucide-react'
import type { BrowserExtensionInfo, BrowserExtensionState } from '../../../../preload/types'

interface ExtensionToolbarProps {
  currentUrl: string
  onManageExtensions?: () => void
  onOpenChange?: (open: boolean) => void
  panelOnly?: boolean
}

type SiteAccess = 'declared' | 'none' | 'unknown'

function isMatchPattern(value: string): boolean {
  return value === '<all_urls>' || /^(?:\*|https?|file):\/\/[^/]+(?:\/.*)?$/.test(value)
}

function matchesHostPattern(pattern: string, url: URL): boolean | undefined {
  if (pattern === '<all_urls>') return url.protocol === 'http:' || url.protocol === 'https:'
  const parsed = /^(https?|file|\*):\/\/([^/]+)(\/.*)?$/.exec(pattern)
  if (!parsed) return undefined
  const [, scheme, patternHost, pathPattern = '/*'] = parsed
  if (scheme === '*' && url.protocol !== 'http:' && url.protocol !== 'https:') return false
  if (scheme !== '*' && `${scheme}:` !== url.protocol) return false
  let hostMatches: boolean
  if (patternHost === '*') {
    hostMatches = true
  } else if (patternHost.startsWith('*.')) {
    const domain = patternHost.slice(2).toLowerCase()
    const host = url.hostname.toLowerCase()
    hostMatches = host === domain || host.endsWith(`.${domain}`)
  } else {
    hostMatches = patternHost.toLowerCase() === url.hostname.toLowerCase()
  }
  if (!hostMatches) return false
  const pathExpression = pathPattern
    .split('*')
    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('.*')
  return new RegExp(`^${pathExpression}$`).test(url.pathname)
}

function getSiteAccess(extension: BrowserExtensionInfo, currentUrl: string): SiteAccess {
  let url: URL
  try {
    url = new URL(currentUrl)
  } catch {
    return 'unknown'
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return 'unknown'
  }

  const patterns = [...extension.hostPermissions, ...extension.permissions.filter(isMatchPattern)]
  const hasActiveTab = extension.permissions.includes('activeTab')
  if (!patterns.length) {
    return hasActiveTab ? 'unknown' : 'none'
  }

  let indeterminate = false
  for (const pattern of new Set(patterns)) {
    const match = matchesHostPattern(pattern, url)
    if (match === true) return 'declared'
    if (match === undefined) indeterminate = true
  }
  return indeterminate || hasActiveTab ? 'unknown' : 'none'
}

function reorderIds(
  ids: string[],
  draggedId: string,
  targetId: string,
  insertAfter: boolean
): string[] {
  const next = ids.filter((id) => id !== draggedId)
  let targetIndex = next.indexOf(targetId)
  if (targetIndex < 0) return ids
  if (insertAfter) targetIndex += 1
  next.splice(targetIndex, 0, draggedId)
  return next
}

function ExtensionToolbar({
  currentUrl,
  onManageExtensions,
  onOpenChange,
  panelOnly = false
}: ExtensionToolbarProps): React.JSX.Element {
  const [state, setState] = useState<BrowserExtensionState>({ extensions: [], warnings: [] })
  const [iconCache, setIconCache] = useState<Map<string, string | null>>(new Map())
  const [open, setOpen] = useState(panelOnly)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [draggedId, setDraggedId] = useState<string | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const iconCacheRef = useRef(new Map<string, string | null>())

  const refresh = useCallback(async (): Promise<void> => {
    setState(await window.browser.getExtensions())
  }, [])
  const updateOpen = useCallback(
    (nextOpen: boolean): void => {
      setOpen(nextOpen)
      if (panelOnly) {
        if (!nextOpen) {
          void window.browser.closeExtensionMenu().catch((cause: unknown) => {
            setError(
              cause instanceof Error ? cause.message : 'No se pudo cerrar el panel de extensiones.'
            )
          })
        }
      } else {
        onOpenChange?.(nextOpen)
      }
    },
    [onOpenChange, panelOnly]
  )

  useEffect(() => {
    let active = true
    const unsubscribe = window.browser.onExtensionsUpdated(setState)
    window.browser
      .getExtensions()
      .then((nextState) => {
        if (active) setState(nextState)
      })
      .catch((cause: unknown) => {
        if (active) {
          setError(
            cause instanceof Error ? cause.message : 'No se pudieron cargar las extensiones.'
          )
        }
      })
    return () => {
      active = false
      unsubscribe()
    }
  }, [])

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent): void => {
      if (!rootRef.current?.contains(event.target as Node)) updateOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') updateOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open, updateOpen])

  const allPinnedExtensions = useMemo(
    () =>
      state.extensions
        .filter((extension) => extension.pinned)
        .sort((left, right) => left.pinnedOrder - right.pinnedOrder),
    [state.extensions]
  )
  const pinnedExtensions = useMemo(
    () => allPinnedExtensions.filter((extension) => extension.enabled),
    [allPinnedExtensions]
  )
  const iconTargets = useMemo(
    () => state.extensions.filter((extension) => extension.pinned || open),
    [open, state.extensions]
  )

  useEffect(() => {
    for (const extension of iconTargets) {
      const key = `${extension.id}:${extension.version}`
      if (iconCacheRef.current.has(key)) continue
      void window.browser
        .getExtensionIcon(extension.id)
        .then((icon) => {
          iconCacheRef.current.set(key, icon)
          setIconCache(new Map(iconCacheRef.current))
        })
        .catch((cause: unknown) => {
          setError(
            cause instanceof Error
              ? cause.message
              : `No se pudo leer el icono de ${extension.name}.`
          )
        })
    }
  }, [iconTargets])

  const changePinned = async (extension: BrowserExtensionInfo): Promise<void> => {
    setBusyId(extension.id)
    setError('')
    try {
      await window.browser.setExtensionPinned(extension.id, !extension.pinned)
      await refresh()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo cambiar el icono fijado.')
    } finally {
      setBusyId(null)
    }
  }

  const openPopup = async (
    extension: BrowserExtensionInfo,
    button: HTMLButtonElement
  ): Promise<void> => {
    if (!extension.enabled || !extension.hasPopup) return
    const rect = button.getBoundingClientRect()
    setError('')
    try {
      await window.browser.openExtensionPopup(extension.id, {
        x: rect.left,
        y: rect.top,
        width: rect.width,
        height: rect.height
      })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo abrir el popup.')
    }
  }

  const openOptions = async (extension: BrowserExtensionInfo): Promise<void> => {
    setError('')
    try {
      await window.browser.openExtensionOptions(extension.id)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo abrir la configuración.')
    }
  }

  const openMenu = async (button: HTMLButtonElement): Promise<void> => {
    const rect = button.getBoundingClientRect()
    setError('')
    try {
      await window.browser.openExtensionMenu(currentUrl, {
        x: rect.left,
        y: rect.top,
        width: rect.width,
        height: rect.height
      })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo abrir el panel de extensiones.')
    }
  }

  const reorder = async (
    targetId: string,
    insertAfter: boolean,
    sourceId = draggedId
  ): Promise<void> => {
    if (!sourceId || sourceId === targetId) return
    const ids = reorderIds(
      allPinnedExtensions.map((extension) => extension.id),
      sourceId,
      targetId,
      insertAfter
    )
    setDraggedId(null)
    try {
      await window.browser.reorderPinnedExtensions(ids)
      await refresh()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo ordenar la barra.')
    }
  }

  const groups = useMemo(() => {
    const entries = state.extensions.map((extension) => ({
      extension,
      access: getSiteAccess(extension, currentUrl)
    }))
    return [
      {
        key: 'declared' as const,
        title: 'Patrón de sitio declarado (no implica acceso efectivo)',
        entries: entries.filter((entry) => entry.access === 'declared')
      },
      {
        key: 'none' as const,
        title: 'Sin patrón de sitio declarado',
        entries: entries.filter((entry) => entry.access === 'none')
      },
      {
        key: 'unknown' as const,
        title: 'Acceso no determinable',
        entries: entries.filter((entry) => entry.access === 'unknown')
      }
    ].filter((group) => group.entries.length)
  }, [currentUrl, state.extensions])

  return (
    <div className={panelOnly ? 'extension-menu-window' : 'extension-toolbar'} ref={rootRef}>
      {!panelOnly && (
        <div aria-label="Extensiones fijadas" className="extension-toolbar-pinned">
          {pinnedExtensions.map((extension) => {
            const icon = iconCache.get(`${extension.id}:${extension.version}`)
            return (
              <button
                aria-label={
                  extension.hasPopup
                    ? `Abrir ${extension.name}`
                    : `${extension.name}, sin popup compatible`
                }
                className="extension-toolbar-icon"
                draggable
                key={extension.id}
                onClick={(event) => void openPopup(extension, event.currentTarget)}
                onDragEnd={() => setDraggedId(null)}
                onDragOver={(event) => event.preventDefault()}
                onDragStart={(event) => {
                  setDraggedId(extension.id)
                  event.dataTransfer.setData('text/plain', extension.id)
                  event.dataTransfer.effectAllowed = 'move'
                }}
                onDrop={(event) => {
                  event.preventDefault()
                  const rect = event.currentTarget.getBoundingClientRect()
                  const sourceId = event.dataTransfer.getData('text/plain')
                  void reorder(extension.id, event.clientX >= rect.left + rect.width / 2, sourceId)
                }}
                title={
                  extension.hasPopup
                    ? extension.name
                    : `${extension.name} — no tiene popup compatible`
                }
                type="button"
              >
                {icon ? (
                  <img alt="" draggable={false} src={icon} />
                ) : (
                  <Puzzle aria-hidden="true" size={17} />
                )}
              </button>
            )
          })}
        </div>
      )}
      {!panelOnly && (
        <button
          aria-expanded={false}
          aria-label="Menú de extensiones"
          className="extension-toolbar-trigger"
          onClick={(event) => void openMenu(event.currentTarget)}
          title="Extensiones"
          type="button"
        >
          <Puzzle size={17} />
        </button>
      )}
      {open && (
        <section aria-label="Extensiones instaladas" className="extension-toolbar-menu">
          <header className="extension-toolbar-menu-header">
            <strong>Extensiones</strong>
            <span>Arrastra los iconos fijados para ordenarlos.</span>
          </header>
          {groups.length ? (
            <div className="extension-toolbar-list">
              {groups.map((group) => (
                <section className="extension-toolbar-group" key={group.key}>
                  <h3>{group.title}</h3>
                  {group.entries.map(({ extension }) => {
                    const icon = iconCache.get(`${extension.id}:${extension.version}`)
                    return (
                      <article className="extension-toolbar-item" key={extension.id}>
                        <div className="extension-toolbar-item-heading">
                          {icon ? (
                            <img alt="" className="extension-toolbar-item-icon" src={icon} />
                          ) : (
                            <Puzzle className="extension-toolbar-item-icon-fallback" size={18} />
                          )}
                          <div className="extension-toolbar-item-title">
                            <strong>{extension.name}</strong>
                            <small>{extension.enabled ? 'Activada' : 'Desactivada'}</small>
                          </div>
                          <button
                            aria-label={
                              extension.pinned
                                ? `Desfijar ${extension.name}`
                                : `Fijar ${extension.name}`
                            }
                            className="extension-toolbar-pin-button"
                            disabled={busyId === extension.id}
                            onClick={() => void changePinned(extension)}
                            title={extension.pinned ? 'Desfijar de la barra' : 'Fijar en la barra'}
                            type="button"
                          >
                            {extension.pinned ? <PinOff size={16} /> : <Pin size={16} />}
                          </button>
                        </div>
                        {extension.error && (
                          <p className="extension-toolbar-error">{extension.error}</p>
                        )}
                        {extension.incompatibilities.length > 0 && (
                          <p className="extension-toolbar-error">
                            {extension.incompatibilities.join(' ')}
                          </p>
                        )}
                        {extension.warnings.length > 0 && (
                          <details className="extension-toolbar-details">
                            <summary>Compatibilidad ({extension.warnings.length})</summary>
                            <ul>
                              {extension.warnings.map((warning, index) => (
                                <li key={`${extension.id}-warning-${index}`}>{warning}</li>
                              ))}
                            </ul>
                          </details>
                        )}
                        <div className="extension-toolbar-item-actions">
                          <button
                            disabled={!extension.enabled || !extension.hasPopup}
                            onClick={(event) => void openPopup(extension, event.currentTarget)}
                            type="button"
                          >
                            {extension.hasPopup ? 'Abrir popup' : 'Sin popup'}
                          </button>
                          {extension.hasOptionsPage && (
                            <button
                              disabled={!extension.enabled}
                              onClick={() => void openOptions(extension)}
                              type="button"
                            >
                              <Settings size={14} />
                              Opciones
                            </button>
                          )}
                        </div>
                        <details className="extension-toolbar-details">
                          <summary>
                            <ShieldCheck size={14} />
                            Permisos declarados (
                            {extension.permissions.length + extension.hostPermissions.length})
                          </summary>
                          <ul>
                            {[...extension.permissions, ...extension.hostPermissions].map(
                              (permission, index) => (
                                <li key={`${extension.id}-${permission}-${index}`}>{permission}</li>
                              )
                            )}
                          </ul>
                          <p>
                            Electron no ofrece una gestión por sitio mediante
                            <code> chrome.permissions</code>; esta lista no confirma permisos
                            efectivos.
                          </p>
                        </details>
                      </article>
                    )
                  })}
                </section>
              ))}
            </div>
          ) : (
            <p className="extension-toolbar-empty">No hay extensiones instaladas.</p>
          )}
          {error && (
            <p className="extension-toolbar-error" role="alert">
              {error}
            </p>
          )}
          <footer className="extension-toolbar-menu-footer">
            <button
              onClick={() => {
                if (panelOnly) {
                  void window.browser.openExtensionManager().catch((cause: unknown) => {
                    setError(
                      cause instanceof Error
                        ? cause.message
                        : 'No se pudo abrir el administrador de extensiones.'
                    )
                  })
                } else {
                  updateOpen(false)
                  onManageExtensions?.()
                }
              }}
              type="button"
            >
              Administrar extensiones
            </button>
          </footer>
        </section>
      )}
    </div>
  )
}

export default ExtensionToolbar
