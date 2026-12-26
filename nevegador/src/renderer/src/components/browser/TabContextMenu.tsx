import type { BrowserTab, TabGroup as TabGroupData } from '../../../../preload/types'

interface TabContextMenuProps {
  tab: BrowserTab
  groups: TabGroupData[]
  x: number
  y: number
  onDismiss: () => void
  onNewTab: () => void | Promise<void>
  onCreateGroup: () => void
  onMoveToGroup: (groupId: string | null) => void | Promise<void>
  onClose: () => void | Promise<void>
  onCloseOthers: () => void | Promise<void>
  onDuplicate: () => void | Promise<void>
  onError: (error: unknown) => void
}

function TabContextMenu({
  tab,
  groups,
  x,
  y,
  onDismiss,
  onNewTab,
  onCreateGroup,
  onMoveToGroup,
  onClose,
  onCloseOthers,
  onDuplicate,
  onError
}: TabContextMenuProps): React.JSX.Element {
  const currentGroup = groups.find((group) => group.id === tab.groupId)
  const otherGroups = groups.filter((group) => group.id !== tab.groupId)
  const menuItem = (
    label: string,
    action: () => void | Promise<void>,
    disabled = false
  ): React.JSX.Element => (
    <button
      className="flex min-h-[34px] w-full items-center rounded-[7px] border-0 bg-transparent px-2.5 text-left text-xs text-[#e4e6eb] hover:enabled:bg-[#3a3b3f] disabled:cursor-default disabled:text-[#777b83]"
      disabled={disabled}
      onClick={() => {
        void Promise.resolve().then(action).then(onDismiss).catch(onError)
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
        className="fixed z-[21] flex w-[258px] max-h-[min(460px,calc(100vh_-_16px))] flex-col overflow-auto rounded-[11px] border border-[#44464b] bg-[#2b2c30] p-1.5 shadow-[0_10px_32px_rgba(0,0,0,0.42)] animate-[menu-in_120ms_ease-out] [-webkit-app-region:no-drag]"
        onContextMenu={(event) => event.preventDefault()}
        role="menu"
        style={{ left: x, top: y }}
      >
        {menuItem('Nueva pestaña', onNewTab)}
        <div className="px-2.5 pt-2 pb-[3px] text-[10px] font-semibold text-[#9399a3]">
          {currentGroup ? 'Mover a otro grupo' : 'Agregar pestaña al grupo'}
        </div>
        {otherGroups.map((group) =>
          menuItem(`${currentGroup ? 'Mover a' : 'Agregar a'} ${group.title}`, () =>
            onMoveToGroup(group.id)
          )
        )}
        <button className="flex min-h-[34px] w-full items-center rounded-[7px] border-0 bg-transparent px-2.5 text-left text-xs text-[#e4e6eb] hover:bg-[#3a3b3f]" onClick={onCreateGroup} role="menuitem" type="button">
          Nuevo grupo
        </button>
        {currentGroup && menuItem('Quitar del grupo', () => onMoveToGroup(null))}
        <div className="mx-[7px] my-[5px] h-px bg-white/[0.075]" />
        {menuItem('Duplicar pestaña', onDuplicate)}
        {menuItem('Cerrar pestaña', onClose)}
        {menuItem('Cerrar otras pestañas', onCloseOthers)}
      </div>
    </>
  )
}

export default TabContextMenu
