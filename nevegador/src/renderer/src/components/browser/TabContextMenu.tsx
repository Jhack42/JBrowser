import { ChevronRight } from 'lucide-react'
import { useState } from 'react'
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
  onToggleMute: () => void | Promise<void>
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
  onToggleMute,
  onError
}: TabContextMenuProps): React.JSX.Element {
  const [groupSubmenuOpen, setGroupSubmenuOpen] = useState(false)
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
  const upcomingItem = (label: string, hasSubmenu = false): React.JSX.Element => (
    <button
      aria-disabled="true"
      className="flex min-h-[34px] w-full cursor-default items-center gap-1.5 rounded-[7px] border-0 bg-transparent px-2.5 text-left text-[11px] text-[#8a8e96]"
      disabled
      role="menuitem"
      type="button"
    >
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <span className="shrink-0 text-[9px] text-[#6f737c]">Próximamente</span>
      {hasSubmenu && <ChevronRight aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />}
    </button>
  )
  const divider = (): React.JSX.Element => (
    <div className="mx-[7px] my-[5px] h-px bg-white/[0.075]" />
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
        className="fixed z-[21] flex w-[258px] max-h-[min(580px,calc(100vh_-_16px))] flex-col overflow-auto rounded-[11px] border border-[#44464b] bg-[#2b2c30] p-1.5 shadow-[0_10px_32px_rgba(0,0,0,0.42)] animate-[menu-in_120ms_ease-out] [-webkit-app-region:no-drag]"
        onContextMenu={(event) => event.preventDefault()}
        role="menu"
        style={{ left: x, top: y }}
      >
        {!currentGroup && menuItem('Nueva pestaña', onNewTab)}
        {upcomingItem('Nueva pestaña a la derecha')}
        {upcomingItem('Nueva vista dividida con la pestaña actual')}
        <button
          aria-expanded={groupSubmenuOpen}
          aria-haspopup="menu"
          className="flex min-h-[34px] w-full items-center gap-2 rounded-[7px] border-0 bg-transparent px-2.5 text-left text-xs text-[#e4e6eb] hover:bg-[#3a3b3f]"
          onClick={() => setGroupSubmenuOpen((open) => !open)}
          onMouseEnter={() => setGroupSubmenuOpen(true)}
          role="menuitem"
          type="button"
        >
          <span className="min-w-0 flex-1 truncate">
            Añadir pestaña al grupo
          </span>
          <ChevronRight aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
        </button>
        {groupSubmenuOpen && (
          <div aria-label="Grupos de pestañas" className="ml-3 flex flex-col border-l border-white/10 pl-1.5" role="menu">
            {otherGroups.length ? (
              otherGroups.map((group) => (
                <button
                  className="flex min-h-[32px] w-full items-center gap-2 rounded-[7px] border-0 bg-transparent px-2 text-left text-xs text-[#e4e6eb] hover:bg-[#3a3b3f]"
                  key={group.id}
                  onClick={() => {
                    void Promise.resolve()
                      .then(() => onMoveToGroup(group.id))
                      .then(onDismiss)
                      .catch(onError)
                  }}
                  role="menuitem"
                  type="button"
                >
                  <span className={`tab-group-color-indicator color-${group.color}`} />
                  <span className="min-w-0 flex-1 truncate">{group.title}</span>
                  <span className="text-[10px] text-[#9297a0]">{group.tabIds.length}</span>
                </button>
              ))
            ) : (
              <span className="px-2 py-2 text-[11px] text-[#9297a0]">No hay otros grupos</span>
            )}
            <button
              className="flex min-h-[32px] w-full items-center rounded-[7px] border-0 bg-transparent px-2 text-left text-xs text-[#e4e6eb] hover:bg-[#3a3b3f]"
              onClick={onCreateGroup}
              role="menuitem"
              type="button"
            >
              Crear grupo nuevo
            </button>
          </div>
        )}
        {currentGroup && menuItem('Quitar del grupo', () => onMoveToGroup(null))}
        {upcomingItem('Mover pestaña a una nueva ventana')}
        {divider()}
        {upcomingItem('Volver a cargar')}
        {menuItem('Duplicar', onDuplicate)}
        {upcomingItem('Fijar')}
        {menuItem(tab.audioMuted ? 'Activar sonido del sitio' : 'Silenciar sitio', onToggleMute)}
        {divider()}
        {upcomingItem('Añadir pestaña a lista de lectura')}
        {upcomingItem('Compartir pestaña con Gemini', true)}
        {upcomingItem('Enviar a tu dispositivo', true)}
        {divider()}
        {upcomingItem('Mostrar pestañas verticalmente')}
        {divider()}
        {menuItem('Cerrar', onClose)}
        {menuItem('Cerrar otras pestañas', onCloseOthers)}
        {upcomingItem('Cerrar pestañas a la derecha')}
      </div>
    </>
  )
}

export default TabContextMenu
