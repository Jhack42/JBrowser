import { ExternalLink, Plus, Trash2, Ungroup, X, type LucideIcon } from 'lucide-react'
import { useRef, useState } from 'react'
import type { TabGroup, TabGroupColor } from '../../../../preload/types'
import TabGroupColorPicker from './TabGroupColorPicker'

interface TabGroupContextMenuProps {
  group: TabGroup
  x: number
  y: number
  onDismiss: () => void
  onRename: (title: string) => void | Promise<void>
  onColorChange: (color: TabGroupColor) => void | Promise<void>
  onNewTab: () => void | Promise<void>
  onMoveToWindow: () => void | Promise<void>
  onRemove: () => void | Promise<void>
  onCloseGroup: () => void | Promise<void>
  onDeleteGroup: () => void | Promise<void>
  onError: (error: unknown) => void
}

function TabGroupContextMenu({
  group,
  x,
  y,
  onDismiss,
  onRename,
  onColorChange,
  onNewTab,
  onMoveToWindow,
  onRemove,
  onCloseGroup,
  onDeleteGroup,
  onError
}: TabGroupContextMenuProps): React.JSX.Element {
  const [title, setTitle] = useState(group.title)
  const [color, setColor] = useState(group.color)
  const savedTitle = useRef(group.title)
  const savedColor = useRef(group.color)
  const menuItem = (
    label: string,
    Icon: LucideIcon,
    action: () => void | Promise<void>
  ): React.JSX.Element => (
    <button
      className="flex min-h-[34px] w-full items-center gap-2.5 rounded-[7px] border-0 bg-transparent px-2.5 text-left text-xs text-[#e4e6eb] hover:bg-[#3a3b3f]"
      onClick={() => {
        void Promise.resolve().then(action).then(onDismiss).catch(onError)
      }}
      role="menuitem"
      type="button"
    >
      <Icon aria-hidden="true" className="h-4 w-4 text-[#c1c5cd]" />
      {label}
    </button>
  )
  const saveTitle = (): void => {
    const nextTitle = title.trim()
    if (!nextTitle) {
      setTitle(savedTitle.current)
      return
    }
    if (nextTitle === savedTitle.current) return
    void Promise.resolve()
      .then(() => onRename(nextTitle))
      .then(() => {
        savedTitle.current = nextTitle
      })
      .catch(onError)
  }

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
        <input
          autoFocus
          aria-label="Nombre del grupo"
          className="mx-2 mb-1 mt-1 h-[38px] rounded-[9px] border border-[#f5a45d] bg-[#202124] px-[10px] text-[12px] text-[#f1f3f4] outline-0 focus:ring-1 focus:ring-[#f5a45d]/30"
          maxLength={40}
          onBlur={saveTitle}
          onChange={(event) => setTitle(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              saveTitle()
              event.currentTarget.blur()
            }
          }}
          value={title}
        />
        <TabGroupColorPicker
          onChange={(nextColor) => {
            setColor(nextColor)
            void Promise.resolve()
              .then(() => onColorChange(nextColor))
              .then(() => {
                savedColor.current = nextColor
              })
              .catch((error: unknown) => {
                setColor(savedColor.current)
                onError(error)
              })
          }}
          value={color}
        />
        <div className="mx-[7px] my-[5px] h-px bg-white/[0.075]" />
        {menuItem('Nueva pestaña en el grupo', Plus, onNewTab)}
        {menuItem('Mover grupo a una nueva ventana', ExternalLink, onMoveToWindow)}
        {menuItem('Cerrar grupo', X, onCloseGroup)}
        <div className="mx-[7px] my-[5px] h-px bg-white/[0.075]" />
        <button
          className="flex min-h-[34px] w-full items-center gap-2.5 rounded-[7px] border-0 bg-transparent px-2.5 text-left text-xs text-[#e4e6eb] hover:bg-[#3a3b3f]"
          onClick={() => {
            void Promise.resolve().then(onRemove).then(onDismiss).catch(onError)
          }}
          role="menuitem"
          type="button"
        >
          <Ungroup aria-hidden="true" className="h-4 w-4 text-[#c1c5cd]" />
          Desagrupar
        </button>
        <button
          className="flex min-h-[34px] w-full items-center gap-2.5 rounded-[7px] border-0 bg-transparent px-2.5 text-left text-xs text-[#e4e6eb] hover:bg-[#3a3b3f]"
          onClick={() => {
            void Promise.resolve().then(onDeleteGroup).then(onDismiss).catch(onError)
          }}
          role="menuitem"
          type="button"
        >
          <Trash2 aria-hidden="true" className="h-4 w-4 text-[#c1c5cd]" />
          Eliminar grupo
        </button>
      </div>
    </>
  )
}

export default TabGroupContextMenu
