import { useState } from 'react'
import type { TabGroup, TabGroupColor } from '../../../../preload/types'
import TabGroupColorPicker from './TabGroupColorPicker'

interface TabGroupContextMenuProps {
  group: TabGroup
  x: number
  y: number
  onDismiss: () => void
  onRename: () => void
  onColorChange: (color: TabGroupColor) => void | Promise<void>
  onToggleCollapsed: (collapsed: boolean) => void | Promise<void>
  onRemove: () => void | Promise<void>
  onCloseGroup: () => void | Promise<void>
  onError: (error: unknown) => void
}

function TabGroupContextMenu({
  group,
  x,
  y,
  onDismiss,
  onRename,
  onColorChange,
  onToggleCollapsed,
  onRemove,
  onCloseGroup,
  onError
}: TabGroupContextMenuProps): React.JSX.Element {
  const [showColors, setShowColors] = useState(false)
  const menuItem = (label: string, action: () => void | Promise<void>): React.JSX.Element => (
    <button
      className="flex min-h-[34px] w-full items-center rounded-[7px] border-0 bg-transparent px-2.5 text-left text-xs text-[#e4e6eb] hover:bg-[#3a3b3f]"
      onClick={() => {
        void Promise.resolve(action()).then(onDismiss).catch(onError)
      }}
      role="menuitem"
      type="button"
    >
      {label}
    </button>
  )

  return (
    <>
      <button
        aria-label="Cerrar menú"
        className="fixed inset-0 z-20 cursor-default border-0 bg-transparent [-webkit-app-region:no-drag]"
        onClick={onDismiss}
        type="button"
      />
      <div
        className="tab-context-menu group-context-menu fixed z-[21] flex w-[258px] max-h-[min(460px,calc(100vh_-_16px))] flex-col overflow-auto rounded-[11px] border border-[#44464b] bg-[#2b2c30] p-1.5 shadow-[0_10px_32px_rgba(0,0,0,0.42)] animate-[menu-in_120ms_ease-out] [-webkit-app-region:no-drag]"
        onContextMenu={(event) => event.preventDefault()}
        role="menu"
        style={{ left: x, top: y }}
      >
        <button className="flex min-h-[34px] w-full items-center rounded-[7px] border-0 bg-transparent px-2.5 text-left text-xs text-[#e4e6eb] hover:bg-[#3a3b3f]" onClick={onRename} role="menuitem" type="button">
          Cambiar nombre
        </button>
        <button
          className="flex min-h-[34px] w-full items-center rounded-[7px] border-0 bg-transparent px-2.5 text-left text-xs text-[#e4e6eb] hover:bg-[#3a3b3f]"
          onClick={() => setShowColors((open) => !open)}
          role="menuitem"
          type="button"
        >
          Cambiar color
        </button>
        {showColors && (
          <TabGroupColorPicker
            onChange={(color) => {
              void Promise.resolve(onColorChange(color)).then(onDismiss).catch(onError)
            }}
            value={group.color}
          />
        )}
        {menuItem(group.collapsed ? 'Expandir grupo' : 'Contraer grupo', () =>
          onToggleCollapsed(!group.collapsed)
        )}
        <div className="mx-[7px] my-[5px] h-px bg-white/[0.075]" />
        {menuItem('Desagrupar', onRemove)}
        {menuItem('Cerrar grupo', onCloseGroup)}
      </div>
    </>
  )
}

export default TabGroupContextMenu
