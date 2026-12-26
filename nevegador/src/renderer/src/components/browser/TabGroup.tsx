import type { DragEvent, MouseEvent } from 'react'
import type { BrowserTab, TabGroup as TabGroupData } from '../../../../preload/types'
import TabGroupLabel from './TabGroupLabel'
import TabItem from './TabItem'

interface TabGroupProps {
  group: TabGroupData
  tabs: BrowserTab[]
  activeTabId: string
  onSelect: (id: string) => void
  onClose: (id: string) => void
  onToggleAudioMute: (tab: BrowserTab) => void
  onTabContextMenu: (event: MouseEvent<HTMLDivElement>, tab: BrowserTab) => void
  onGroupContextMenu: (event: MouseEvent<HTMLButtonElement>, group: TabGroupData) => void
  onTabDragStart: (event: DragEvent<HTMLDivElement>, tab: BrowserTab) => void
  onTabDragEnd: (event: DragEvent<HTMLDivElement>, tab: BrowserTab) => void
  onTabDrop: (event: DragEvent<HTMLDivElement>, tab: BrowserTab) => void
  onGroupDragStart: (event: DragEvent<HTMLButtonElement>, group: TabGroupData) => void
  onGroupDrop: (event: DragEvent<HTMLButtonElement>, group: TabGroupData) => void
  onToggle: (group: TabGroupData) => void
}

function TabGroup({
  group,
  tabs,
  activeTabId,
  onSelect,
  onClose,
  onToggleAudioMute,
  onTabContextMenu,
  onGroupContextMenu,
  onTabDragStart,
  onTabDragEnd,
  onTabDrop,
  onGroupDragStart,
  onGroupDrop,
  onToggle
}: TabGroupProps): React.JSX.Element {
  const active = tabs.some((tab) => tab.id === activeTabId)

  return (
    <div
      className={`tab-group color-${group.color} relative flex w-max flex-none items-end gap-0.5 rounded-t-[9px] pr-0.5 ${group.collapsed ? 'collapsed' : ''}`}
      data-group-id={group.id}
    >
      <TabGroupLabel
        active={active}
        group={group}
        onContextMenu={(event) => onGroupContextMenu(event, group)}
        onDragStart={(event) => onGroupDragStart(event, group)}
        onDrop={(event) => onGroupDrop(event, group)}
        onToggle={() => onToggle(group)}
      />
      {!group.collapsed &&
        tabs.map((tab) => (
          <TabItem
            active={tab.id === activeTabId}
            key={tab.id}
            onClose={() => onClose(tab.id)}
            onContextMenu={(event) => onTabContextMenu(event, tab)}
            onDragStart={(event) => onTabDragStart(event, tab)}
            onDragEnd={(event) => onTabDragEnd(event, tab)}
            onDrop={(event) => onTabDrop(event, tab)}
            onSelect={() => onSelect(tab.id)}
            onToggleAudioMute={() => onToggleAudioMute(tab)}
            tab={tab}
          />
        ))}
    </div>
  )
}

export default TabGroup
