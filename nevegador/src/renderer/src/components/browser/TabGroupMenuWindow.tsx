import { Copy } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { TabGroup } from '../../../../preload/types'
import TabGroupContextMenu from './TabGroupContextMenu'

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'No se pudo completar la acción del grupo.'
}

function TabGroupMenuWindow(): React.JSX.Element {
  const groupId = new URLSearchParams(window.location.search).get('group-id') ?? ''
  const [group, setGroup] = useState<TabGroup | null>(null)
  const [error, setError] = useState('')
  const [copyStatus, setCopyStatus] = useState('')
  const contentRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let active = true
    window.browser
      .getTabs()
      .then((organization) => {
        const found = organization.groups.find((item) => item.id === groupId)
        if (!found) throw new Error('El grupo de pestañas ya no existe.')
        if (active) setGroup(found)
      })
      .catch((cause: unknown) => {
        if (active) setError(getErrorMessage(cause))
      })
    return () => {
      active = false
    }
  }, [groupId])

  useEffect(() => {
    const content = contentRef.current
    if (!content || (!group && !error)) return

    let active = true
    const frame = requestAnimationFrame(() => {
      const height = Math.ceil(content.scrollHeight) + 8
      void window.browser.resizeTabGroupMenu(height).catch((cause: unknown) => {
        if (active) setError(getErrorMessage(cause))
      })
    })
    return () => {
      active = false
      cancelAnimationFrame(frame)
    }
  }, [error, group, copyStatus])

  const dismiss = (): void => {
    void window.browser
      .closeTabGroupMenu()
      .catch((cause: unknown) => setError(getErrorMessage(cause)))
  }

  const renameGroup = async (title: string): Promise<void> => {
    if (!group) return
    await window.browser.updateTabGroup(group.id, { title })
  }

  const copyError = (): void => {
    setCopyStatus('')
    void window.browser
      .copyText(error)
      .then(() => setCopyStatus('Error copiado al portapapeles.'))
      .catch((cause: unknown) => setCopyStatus(`No se pudo copiar: ${getErrorMessage(cause)}`))
  }

  return (
    <div className="tab-context-menu-window overflow-y-auto">
      <div className="w-full" ref={contentRef}>
        {group && (
          <TabGroupContextMenu
            group={group}
            onCloseGroup={async () => {
              await window.browser.closeTabGroup(group.id)
            }}
            onColorChange={async (color) => {
              await window.browser.updateTabGroup(group.id, { color })
            }}
            onDismiss={dismiss}
            onError={(cause) => {
              setCopyStatus('')
              setError(getErrorMessage(cause))
            }}
            onDeleteGroup={async () => {
              await window.browser.deleteTabGroup(group.id)
            }}
            onMoveToWindow={async () => {
              await window.browser.moveTabGroupToWindow(group.id)
            }}
            onNewTab={async () => {
              const { tab: newTab } = await window.browser.newTab()
              try {
                await window.browser.moveTabToGroup(newTab.id, group.id)
              } catch (cause) {
                try {
                  await window.browser.closeTab(newTab.id)
                } catch (cleanupError) {
                  throw new AggregateError(
                    [cause, cleanupError],
                    'No se pudo añadir la pestaña al grupo ni cerrar la pestaña nueva.',
                    { cause: cleanupError }
                  )
                }
                throw cause
              }
            }}
            onRemove={async () => {
              await window.browser.removeTabGroup(group.id)
            }}
            onRename={renameGroup}
            x={0}
            y={0}
          />
        )}
        {!group && !error && (
          <p className="flex h-full w-full items-center justify-center p-4 text-xs text-[#aeb3bd]">
            Cargando grupo…
          </p>
        )}
        {error && (
          <div
            className="relative z-[21] mx-2 mb-2 flex flex-col gap-2 rounded-[10px] border border-[#f28b82]/35 bg-[#2b2021] p-3 text-xs text-[#f2a29a]"
            role="alert"
          >
            <p className="max-h-32 overflow-y-auto whitespace-pre-wrap break-words">{error}</p>
            <div className="flex items-center justify-between gap-2">
              <span
                aria-live="polite"
                className="min-w-0 flex-1 break-words text-[10px] text-white/65"
              >
                {copyStatus}
              </span>
              <div className="flex flex-none gap-1.5">
                <button
                  aria-label="Copiar error"
                  className="grid h-7 w-7 place-items-center rounded-md border border-white/10 bg-[#35363a] text-[#e8eaed] hover:bg-[#44464b]"
                  onClick={copyError}
                  title="Copiar error"
                  type="button"
                >
                  <Copy aria-hidden="true" size={14} />
                </button>
                <button
                  className="rounded-md border border-white/10 bg-[#35363a] px-2.5 py-1 text-[#e8eaed] hover:bg-[#44464b]"
                  onClick={dismiss}
                  type="button"
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default TabGroupMenuWindow
