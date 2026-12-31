import { useLayoutEffect, useRef, useState, type DragEvent, type MouseEvent } from 'react'
import { Plus } from 'lucide-react'
import type { BrowserTab, TabGroup, TabGroupColor } from '../../../../preload/types'
import CreateTabGroupDialog from './CreateTabGroupDialog'
import TabGroupComponent from './TabGroup'
import TabItem from './TabItem'
import WindowControls from './WindowControls'

interface TabBarProps {
  tabs: BrowserTab[]
  groups: TabGroup[]
  activeTabId: string
  onSelect: (id: string) => void
  onClose: (id: string) => void
  onNewTab: () => Promise<string | undefined>
  onCreateGroup: (tabId: string, title: string, color: TabGroupColor) => Promise<string | undefined>
  onDropTab: (tabId: string, beforeTabId: string | undefined, groupId: string | null) => void
  onMoveGroup: (groupId: string, beforeTabId: string | undefined) => void
  onUpdateGroup: (
    groupId: string,
    updates: { title?: string; color?: TabGroupColor; collapsed?: boolean }
  ) => void
  maximized: boolean
  onMinimize: () => void
  onToggleMaximize: () => void
  onCloseWindow: () => void
  onError: (message: string) => void
}

type ContextState = { kind: 'new-tab'; x: number; y: number }
type TabBarItem =
  | { key: string; kind: 'group'; group: TabGroup; firstTabId: string }
  | { key: string; kind: 'tab'; tab: BrowserTab }

function TabBar({
  tabs,
  groups,
  activeTabId,
  onSelect,
  onClose,
  onNewTab,
  onCreateGroup,
  onDropTab,
  onMoveGroup,
  onUpdateGroup,
  maximized,
  onMinimize,
  onToggleMaximize,
  onCloseWindow,
  onError
}: TabBarProps): React.JSX.Element {
  const [context, setContext] = useState<ContextState | null>(null)
  const [dialog, setDialog] = useState<{ tabId: string; group?: TabGroup } | null>(null)
  const [appendDrop, setAppendDrop] = useState(false)
  const scrollAreaRef = useRef<HTMLDivElement>(null)
  const tabListRef = useRef<HTMLDivElement>(null)
  const previousTabPositions = useRef(new Map<string, number>())
  const lastHoverMove = useRef('')
  const activeDragTabId = useRef<string | undefined>(undefined)
  const groupsById = new Map(groups.map((group) => [group.id, group]))
  const addedGroups = new Set<string>()
  const barItems: TabBarItem[] = []
  for (const tab of tabs) {
    const group = tab.groupId ? groupsById.get(tab.groupId) : undefined
    if (group) {
      if (!addedGroups.has(group.id)) {
        addedGroups.add(group.id)
        barItems.push({
          key: `group:${group.id}`,
          kind: 'group',
          group,
          firstTabId: tab.id
        })
      }
    } else {
      barItems.push({ key: `tab:${tab.id}`, kind: 'tab', tab })
    }
  }
  for (const group of groups) {
    if (!addedGroups.has(group.id) && group.tabIds.length === 0) {
      barItems.push({
        key: `group:${group.id}`,
        kind: 'group',
        group,
        firstTabId: ''
      })
    }
  }

  useLayoutEffect(() => {
    const scrollArea = scrollAreaRef.current
    const tabList = tabListRef.current
    const newTabButton = scrollArea?.querySelector<HTMLButtonElement>('.new-tab-button')
    if (!scrollArea || !tabList || !newTabButton) return

    const updateTabWidth = (): void => {
      const visibleTabCount = tabList.querySelectorAll('.tab-item').length
      if (visibleTabCount === 0) return

      const listStyles = window.getComputedStyle(tabList)
      const tabMinWidth = Number.parseFloat(listStyles.getPropertyValue('--tab-min-width')) || 56
      const tabMaxWidth = Number.parseFloat(listStyles.getPropertyValue('--tab-max-width')) || 230
      const listGap = Number.parseFloat(listStyles.columnGap) || 0
      const buttonStyles = window.getComputedStyle(newTabButton)
      let fixedWidth = newTabButton.offsetWidth + (Number.parseFloat(buttonStyles.marginLeft) || 0)

      fixedWidth += Math.max(0, tabList.children.length - 1) * listGap
      for (const group of tabList.querySelectorAll<HTMLElement>('.tab-group')) {
        const label = group.querySelector<HTMLElement>('.tab-group-label')
        if (!label) continue
        const groupStyles = window.getComputedStyle(group)
        const groupGap = Number.parseFloat(groupStyles.columnGap) || 0
        const groupTabCount = group.querySelectorAll('.tab-item').length
        fixedWidth +=
          label.offsetWidth +
          (Number.parseFloat(groupStyles.paddingLeft) || 0) +
          (Number.parseFloat(groupStyles.paddingRight) || 0) +
          groupTabCount * groupGap
      }

      const availableWidth = scrollArea.clientWidth - fixedWidth
      const tabWidth = Math.max(
        tabMinWidth,
        Math.min(tabMaxWidth, availableWidth / visibleTabCount)
      )
      tabList.style.setProperty('--tab-width', `${tabWidth}px`)
    }

    const observer = new ResizeObserver(updateTabWidth)
    observer.observe(scrollArea)
    for (const label of tabList.querySelectorAll<HTMLElement>('.tab-group-label')) {
      observer.observe(label)
    }
    updateTabWidth()

    return () => observer.disconnect()
  }, [groups, tabs])

  useLayoutEffect(() => {
    const positions = new Map<string, number>()
    for (const element of tabListRef.current?.querySelectorAll<HTMLElement>('.tab-item') ?? []) {
      const tabId = element.dataset.tabId
      if (!tabId) continue
      const left = element.getBoundingClientRect().left
      const previousLeft = previousTabPositions.current.get(tabId)
      if (previousLeft !== undefined && Math.abs(previousLeft - left) > 1) {
        element.animate(
          [{ transform: `translateX(${previousLeft - left}px)` }, { transform: 'translateX(0)' }],
          { duration: 180, easing: 'ease-out' }
        )
      }
      positions.set(tabId, left)
    }
    previousTabPositions.current = positions
  }, [tabs])

  const showContextMenu = (
    kind: 'tab' | 'group' | 'new-tab',
    event: MouseEvent<HTMLElement>,
    data?: BrowserTab | TabGroup
  ): void => {
    event.preventDefault()
    if (kind === 'group' && data && 'tabIds' in data) {
      setContext(null)
      void window.browser
        .openTabGroupMenu(data.id, { x: event.clientX, y: event.clientY })
        .catch((cause: unknown) =>
          onError(cause instanceof Error ? cause.message : 'No se pudo abrir el menú del grupo.')
        )
      return
    }
    if (kind === 'tab' && data && 'url' in data) {
      setContext(null)
      void window.browser
        .openTabContextMenu(data.id, { x: event.clientX, y: event.clientY })
        .catch((cause: unknown) =>
          onError(cause instanceof Error ? cause.message : 'No se pudo abrir el menú de pestaña.')
        )
      return
    }
    const position = {
      x: Math.max(8, Math.min(event.clientX, window.innerWidth - 278)),
      y: Math.max(8, Math.min(event.clientY, window.innerHeight - 360))
    }
    setContext({ kind: 'new-tab', ...position })
  }

  const startTabDrag = (event: DragEvent<HTMLDivElement>, tab: BrowserTab): void => {
    lastHoverMove.current = ''
    activeDragTabId.current = tab.id
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('application/x-browser-tab-id', tab.id)
  }

  const endTabDrag = (event: DragEvent<HTMLDivElement>, tab: BrowserTab): void => {
    lastHoverMove.current = ''
    activeDragTabId.current = undefined
    void window.browser
      .detachTab(tab.id, event.screenX, event.screenY)
      .catch((cause: unknown) =>
        onError(cause instanceof Error ? cause.message : 'No se pudo separar la pestaña.')
      )
  }

  const startGroupDrag = (event: DragEvent<HTMLButtonElement>, group: TabGroup): void => {
    activeDragTabId.current = undefined
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('application/x-browser-group-id', group.id)
  }

  const draggedGroupId = (event: DragEvent<HTMLElement>): string | undefined =>
    event.dataTransfer.getData('application/x-browser-group-id') || undefined

  const getBeforeTabIdForGroupDrop = (
    sourceGroupId: string,
    targetItemKey: string,
    clientX: number,
    targetBounds: DOMRect
  ): string | undefined => {
    const items = barItems.filter(
      (item) => item.kind !== 'group' || item.group.id !== sourceGroupId
    )
    const targetIndex = items.findIndex((item) => item.key === targetItemKey)
    if (targetIndex < 0) return undefined
    const insertIndex =
      targetIndex + (clientX >= targetBounds.left + targetBounds.width / 2 ? 1 : 0)
    const nextItem = items[insertIndex]
    return nextItem?.kind === 'group'
      ? nextItem.firstTabId || undefined
      : nextItem?.tab.id
  }

  const draggedTabId = (event: DragEvent<HTMLElement>): string | undefined =>
    activeDragTabId.current ||
    event.dataTransfer.getData('application/x-browser-tab-id') ||
    undefined

  const getBeforeTabId = (
    target: BrowserTab,
    clientX: number,
    movingTabId: string
  ): string | undefined => {
    const elements = [...(tabListRef.current?.querySelectorAll<HTMLElement>('.tab-item') ?? [])]
    const targetIndex = elements.findIndex((element) => element.dataset.tabId === target.id)
    if (targetIndex < 0) return target.id
    const targetElement = elements[targetIndex]
    const insertBefore =
      clientX <
      targetElement.getBoundingClientRect().left + targetElement.getBoundingClientRect().width / 2
    return insertBefore
      ? target.id
      : elements.slice(targetIndex + 1).find((element) => element.dataset.tabId !== movingTabId)
          ?.dataset.tabId
  }

  const handleTabListDragOver = (event: DragEvent<HTMLDivElement>): void => {
    const sourceId = draggedTabId(event)
    if (!sourceId || !tabs.some((tab) => tab.id === sourceId)) return
    const targetElement =
      event.target instanceof Element ? event.target.closest<HTMLElement>('.tab-item') : null
    const targetId = targetElement?.dataset.tabId
    const target = targetId ? tabs.find((tab) => tab.id === targetId) : undefined
    if (!target || target.id === sourceId) return

    const beforeTabId = getBeforeTabId(target, event.clientX, sourceId)
    const groupId = target.groupId ?? null
    const positionKey = `${sourceId}:${beforeTabId ?? ''}:${groupId ?? ''}`
    if (lastHoverMove.current === positionKey) return
    lastHoverMove.current = positionKey
    onDropTab(sourceId, beforeTabId, groupId)
  }

  const handleTabDrop = (event: DragEvent<HTMLDivElement>, target: BrowserTab): void => {
    event.preventDefault()
    event.stopPropagation()
    const sourceGroupId = draggedGroupId(event)
    if (sourceGroupId) {
      if (target.groupId === sourceGroupId) return
      onMoveGroup(
        sourceGroupId,
        getBeforeTabIdForGroupDrop(
          sourceGroupId,
          target.groupId ? `group:${target.groupId}` : `tab:${target.id}`,
          event.clientX,
          event.currentTarget.getBoundingClientRect()
        )
      )
      return
    }
    const sourceId = draggedTabId(event)
    if (!sourceId || sourceId === target.id) return
    onDropTab(sourceId, getBeforeTabId(target, event.clientX, sourceId), target.groupId ?? null)
  }

  const handleTabListDrop = (event: DragEvent<HTMLDivElement>): void => {
    event.preventDefault()
    event.stopPropagation()
    setAppendDrop(false)
    const sourceGroupId = draggedGroupId(event)
    if (sourceGroupId) {
      onMoveGroup(sourceGroupId, undefined)
      return
    }
    const sourceId = draggedTabId(event)
    if (sourceId) onDropTab(sourceId, undefined, null)
  }

  const handleGroupDrop = (event: DragEvent<HTMLButtonElement>, target: TabGroup): void => {
    event.preventDefault()
    event.stopPropagation()
    const sourceGroupId = draggedGroupId(event)
    if (sourceGroupId) {
      if (sourceGroupId === target.id) return
      const targetBounds =
        event.currentTarget.closest<HTMLElement>('.tab-group')?.getBoundingClientRect() ??
        event.currentTarget.getBoundingClientRect()
      onMoveGroup(
        sourceGroupId,
        getBeforeTabIdForGroupDrop(
          sourceGroupId,
          `group:${target.id}`,
          event.clientX,
          targetBounds
        )
      )
      return
    }
    const sourceTabId = draggedTabId(event)
    if (sourceTabId) onDropTab(sourceTabId, undefined, target.id)
  }

  const toggleTabAudioMute = (tab: BrowserTab): void => {
    void window.browser
      .setTabAudioMuted(tab.id, !tab.audioMuted)
      .catch((cause: unknown) =>
        onError(
          cause instanceof Error ? cause.message : 'No se pudo cambiar el audio de la pestaña.'
        )
      )
  }

  const createGroupFromNewTab = async (): Promise<void> => {
    setContext(null)
    const tabId = await onNewTab()
    if (tabId) setDialog({ tabId })
  }

  const saveDialog = async (title: string, color: TabGroupColor): Promise<void> => {
    if (!dialog) return
    if (dialog.group) onUpdateGroup(dialog.group.id, { title, color })
    else await onCreateGroup(dialog.tabId, title, color)
    setDialog(null)
  }

  return (
    <div className="flex h-[var(--tab-strip-height)] items-end gap-1.5 bg-[#17181a] pl-2.5 [-webkit-app-region:drag]">
      <div
        className={`relative flex min-w-0 flex-1 items-end overflow-x-auto overflow-y-hidden [scrollbar-width:none] [-webkit-overflow-scrolling:touch] [-webkit-app-region:no-drag] ${appendDrop ? 'dock-target' : ''}`}
        onDragOver={(event) => {
          event.preventDefault()
          const tabTarget =
            event.target instanceof Element &&
            event.target.closest('.tab-item, .tab-group-label') !== null
          setAppendDrop(!tabTarget)
        }}
        onDragLeave={(event) => {
          if (
            event.relatedTarget instanceof Node &&
            event.currentTarget.contains(event.relatedTarget)
          ) {
            return
          }
          setAppendDrop(false)
        }}
        onDrop={handleTabListDrop}
        ref={scrollAreaRef}
      >
        <div
          aria-label="Pestañas abiertas"
          className="flex w-max flex-none items-end gap-0.5 [--tab-max-width:248px] [--tab-min-width:64px] [--tab-width:192px]"
          onDragOver={handleTabListDragOver}
          ref={tabListRef}
          role="tablist"
        >
          {barItems.map((item) =>
            item.kind === 'group' ? (
              <TabGroupComponent
                activeTabId={activeTabId}
                group={item.group}
                key={item.key}
                onClose={onClose}
                onGroupContextMenu={(event, target) => showContextMenu('group', event, target)}
                onGroupDragStart={startGroupDrag}
                onGroupDrop={handleGroupDrop}
                onSelect={onSelect}
                onTabContextMenu={(event, tab) => showContextMenu('tab', event, tab)}
                onTabDragStart={startTabDrag}
                onTabDragEnd={endTabDrag}
                onTabDrop={handleTabDrop}
                onToggle={(target) => onUpdateGroup(target.id, { collapsed: !target.collapsed })}
                onToggleAudioMute={toggleTabAudioMute}
                tabs={tabs.filter((tab) => tab.groupId === item.group.id)}
              />
            ) : (
              <TabItem
                active={item.tab.id === activeTabId}
                key={item.key}
                onClose={() => onClose(item.tab.id)}
                onContextMenu={(event) => showContextMenu('tab', event, item.tab)}
                onDragStart={(event) => startTabDrag(event, item.tab)}
                onDragEnd={(event) => endTabDrag(event, item.tab)}
                onDrop={(event) => handleTabDrop(event, item.tab)}
                onSelect={() => onSelect(item.tab.id)}
                onToggleAudioMute={() => toggleTabAudioMute(item.tab)}
                tab={item.tab}
              />
            )
          )}
        </div>
        <button
          aria-label="Nueva pestaña"
          className="new-tab-button icon-button ml-2 mb-0.5 grid h-8 w-8 flex-none place-items-center rounded-lg text-[#9aa0a6] hover:bg-[#35363a] hover:text-[#f1f3f4] [-webkit-app-region:no-drag]"
          onClick={() => void onNewTab()}
          onContextMenu={(event) => showContextMenu('new-tab', event)}
          type="button"
        >
          <Plus size={18} />
        </button>
        <div aria-hidden="true" className="h-[calc(var(--tab-strip-height)_-_3px)] min-w-0 flex-1 [-webkit-app-region:drag]" />
      </div>
      <WindowControls
        maximized={maximized}
        onClose={onCloseWindow}
        onMinimize={onMinimize}
        onToggleMaximize={onToggleMaximize}
      />
      {context?.kind === 'new-tab' && (
        <>
          <button
            aria-label="Cerrar menú"
            className="fixed inset-0 z-20 border-0 bg-transparent [-webkit-app-region:no-drag]"
            onClick={() => setContext(null)}
            type="button"
          />
          <div
            className="fixed z-[21] flex w-[258px] max-h-[min(460px,calc(100vh_-_16px))] flex-col overflow-auto rounded-[11px] border border-[#44464b] bg-[#2b2c30] p-1.5 shadow-[0_10px_32px_rgba(0,0,0,0.42)] animate-[menu-in_120ms_ease-out] [-webkit-app-region:no-drag]"
            role="menu"
            style={{ left: context.x, top: context.y }}
          >
            <button
              className="flex min-h-[34px] w-full items-center rounded-[7px] border-0 bg-transparent px-2.5 text-left text-xs text-[#e4e6eb] hover:bg-[#3a3b3f]"
              onClick={() => {
                setContext(null)
                void onNewTab()
              }}
              role="menuitem"
              type="button"
            >
              Nueva pestaña
            </button>
            <button
              className="flex min-h-[34px] w-full items-center rounded-[7px] border-0 bg-transparent px-2.5 text-left text-xs text-[#e4e6eb] hover:bg-[#3a3b3f]"
              onClick={() => void createGroupFromNewTab()}
              role="menuitem"
              type="button"
            >
              Crear grupo con una pestaña nueva
            </button>
          </div>
        </>
      )}
      {dialog && (
        <CreateTabGroupDialog
          color={dialog.group?.color}
          onCancel={() => setDialog(null)}
          onSave={(title, color) => void saveDialog(title, color)}
          title={dialog.group?.title}
        />
      )}
    </div>
  )
}

export default TabBar
