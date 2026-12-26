import { ChevronDown, ChevronRight } from 'lucide-react'
import type { DragEvent, MouseEvent } from 'react'
import type { TabGroup } from '../../../../preload/types'

interface TabGroupLabelProps {
  group: TabGroup
  active: boolean
  onToggle: () => void
  onContextMenu: (event: MouseEvent<HTMLButtonElement>) => void
  onDragStart: (event: DragEvent<HTMLButtonElement>) => void
  onDrop: (event: DragEvent<HTMLButtonElement>) => void
}

function TabGroupLabel({
  group,
  active,
  onToggle,
  onContextMenu,
  onDragStart,
  onDrop
}: TabGroupLabelProps): React.JSX.Element {
  return (
    <button
      aria-expanded={!group.collapsed}
      className={`tab-group-label mb-[3px] flex h-[calc(var(--tab-strip-height)_-_12px)] min-w-16 max-w-[180px] min-h-0 flex-none cursor-pointer items-center gap-1 overflow-hidden rounded-[7px] border-0 px-2 text-[11px] font-semibold whitespace-nowrap transition-[background-color,color,max-width] duration-[140ms] [-webkit-app-region:no-drag] hover:bg-[color-mix(in_srgb,var(--group-color)_24%,#242528)] ${active ? 'bg-[color-mix(in_srgb,var(--group-color)_24%,#242528)] text-[color-mix(in_srgb,var(--group-color)_85%,white)] shadow-[inset_0_-2px_color-mix(in_srgb,var(--group-color)_75%,transparent)]' : 'bg-[color-mix(in_srgb,var(--group-color)_16%,#222327)] text-[color-mix(in_srgb,var(--group-color)_73%,#f1f3f4)]'}`}
      draggable
      onClick={onToggle}
      onContextMenu={onContextMenu}
      onDragOver={(event) => event.preventDefault()}
      onDragStart={onDragStart}
      onDrop={onDrop}
      title={`${group.title} · ${group.tabIds.length} pestañas`}
      type="button"
    >
      {group.collapsed ? <ChevronRight className="h-4 w-4 flex-none" size={14} /> : <ChevronDown className="h-4 w-4 flex-none" size={14} />}
      <span className="tab-group-color-indicator" />
      <span className="tab-group-label-title">{group.title}</span>
      <span className="tab-group-count">{group.tabIds.length}</span>
    </button>
  )
}

export default TabGroupLabel
