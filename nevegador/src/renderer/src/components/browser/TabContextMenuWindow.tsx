import { useEffect, useState } from 'react'
import type { BrowserTab, TabGroup } from '../../../../preload/types'
import CreateTabGroupDialog from './CreateTabGroupDialog'
import TabContextMenu from './TabContextMenu'

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'No se pudo completar la acción de la pestaña.'
}

function TabContextMenuWindow(): React.JSX.Element {
  const tabId = new URLSearchParams(window.location.search).get('tab-id') ?? ''
  const [tab, setTab] = useState<BrowserTab | null>(null)
  const [groups, setGroups] = useState<TabGroup[]>([])
  const [creatingGroup, setCreatingGroup] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    window.browser
      .getTabs()
      .then((organization) => {
        const found = organization.tabs.find((item) => item.id === tabId)
        if (!found) throw new Error('La pestaña ya no existe.')
        if (active) {
          setTab(found)
          setGroups(organization.groups)
        }
      })
      .catch((cause: unknown) => {
        if (active) setError(getErrorMessage(cause))
      })
    return () => {
      active = false
    }
  }, [tabId])

  const dismiss = (): void => {
    void window.browser
      .closeTabContextMenu()
      .catch((cause: unknown) => setError(getErrorMessage(cause)))
  }

  const createGroup = async (title: string, color: TabGroup['color']): Promise<void> => {
    if (!tab) return
    try {
      await window.browser.createTabGroup(tab.id, title, color)
      dismiss()
    } catch (cause) {
      setError(getErrorMessage(cause))
    }
  }

  return (
    <div className="tab-context-menu-window">
      {tab && !creatingGroup && (
        <TabContextMenu
          groups={groups}
          onClose={async () => {
            await window.browser.closeTab(tab.id)
          }}
          onCloseOthers={async () => {
            await window.browser.closeOtherTabs(tab.id)
          }}
          onCreateGroup={() => setCreatingGroup(true)}
          onDismiss={dismiss}
          onDuplicate={async () => {
            await window.browser.duplicateTab(tab.id)
          }}
          onError={(cause) => setError(getErrorMessage(cause))}
          onMoveToGroup={async (groupId) => {
            await window.browser.moveTabToGroup(tab.id, groupId)
          }}
          onNewTab={async () => {
            await window.browser.newTab()
          }}
          onToggleMute={async () => {
            await window.browser.setTabAudioMuted(tab.id, !tab.audioMuted)
          }}
          tab={tab}
          x={0}
          y={0}
        />
      )}
      {tab && creatingGroup && (
        <CreateTabGroupDialog
          error={error}
          onCancel={dismiss}
          onSave={(title, color) => void createGroup(title, color)}
        />
      )}
      {!tab && !error && <p className="flex h-full w-full items-center justify-center p-4 text-xs text-[#aeb3bd]">Cargando pestaña…</p>}
      {error && !creatingGroup && (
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

export default TabContextMenuWindow
