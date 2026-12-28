import { useEffect, useState } from 'react'
import type { TabGroup } from '../../../../preload/types'
import TabGroupContextMenu from './TabGroupContextMenu'

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'No se pudo completar la acción del grupo.'
}

function TabGroupMenuWindow(): React.JSX.Element {
  const groupId = new URLSearchParams(window.location.search).get('group-id') ?? ''
  const [group, setGroup] = useState<TabGroup | null>(null)
  const [error, setError] = useState('')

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

  const dismiss = (): void => {
    void window.browser
      .closeTabGroupMenu()
      .catch((cause: unknown) => setError(getErrorMessage(cause)))
  }

  const renameGroup = async (title: string): Promise<void> => {
    if (!group) return
    await window.browser.updateTabGroup(group.id, { title })
  }

  return (
    <div className="tab-context-menu-window">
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
          onError={(cause) => setError(getErrorMessage(cause))}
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
      {!group && !error && <p className="flex h-full w-full items-center justify-center p-4 text-xs text-[#aeb3bd]">Cargando grupo…</p>}
      {error && (
        <div className="flex w-full flex-col gap-2.5 rounded-[10px] border border-[#f28b82]/35 bg-[#2b2021] p-3 text-xs text-[#f2a29a]" role="alert">
          <span>{error}</span>
          <button className="self-end rounded-md border border-white/10 bg-[#35363a] px-2.5 py-1 text-[#e8eaed]" onClick={dismiss} type="button">
            Cerrar
          </button>
        </div>
      )}
    </div>
  )
}

export default TabGroupMenuWindow
