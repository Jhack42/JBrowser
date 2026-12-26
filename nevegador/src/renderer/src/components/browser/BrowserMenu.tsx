import { useState } from 'react'
import {
  Bookmark,
  CircleHelp,
  Clock3,
  Download,
  Ellipsis,
  FilePlus2,
  Settings,
  Wrench,
  ZoomIn,
  ZoomOut
} from 'lucide-react'

interface BrowserMenuProps {
  onAction: (action: string) => void
  onOpenChange: (open: boolean) => void
}

function BrowserMenu({ onAction, onOpenChange }: BrowserMenuProps): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const toggleMenu = (): void => {
    const next = !open
    setOpen(next)
    onOpenChange(next)
  }
  const items = [
    { id: 'new-tab', label: 'Nueva pestaña', icon: FilePlus2 },
    { id: 'new-window', label: 'Nueva ventana', icon: FilePlus2 },
    { id: 'history', label: 'Historial', icon: Clock3 },
    { id: 'downloads', label: 'Descargas', icon: Download },
    { id: 'bookmarks', label: 'Marcadores', icon: Bookmark }
  ]

  return (
    <div className="relative flex-none">
      <button
        aria-expanded={open}
        aria-label="Menú principal"
        className={`grid h-8 w-8 place-items-center rounded-lg text-[#9aa0a6] transition hover:bg-[#35363a] hover:text-[#e8eaed] ${open ? 'bg-[#35363a] text-[#e8eaed]' : ''}`}
        onClick={toggleMenu}
        type="button"
      >
        <Ellipsis size={20} />
      </button>
      {open && (
        <>
          <button
            aria-label="Cerrar menú"
            className="fixed inset-0 z-10 cursor-default border-0 bg-transparent"
            onClick={() => {
              setOpen(false)
              onOpenChange(false)
            }}
            type="button"
          />
          <div className="absolute top-[43px] right-0 z-20 grid w-[286px] gap-0.5 rounded-[14px] border border-[#414247] bg-[#292a2d] p-[7px] shadow-[0_12px_36px_rgba(0,0,0,0.4)] animate-[menu-in_120ms_ease-out]">
            {items.map(({ id, label, icon: Icon }) => (
              <button
                className="flex min-h-9 items-center gap-3 rounded-lg px-2.5 text-left text-[13px] text-[#d7d9de] transition hover:bg-[#3a3b3f]"
                key={id}
                onClick={() => {
                  setOpen(false)
                  onOpenChange(false)
                  onAction(id)
                }}
                type="button"
              >
                <Icon size={16} />
                <span>{label}</span>
              </button>
            ))}
            <div className="mx-2 my-1.5 h-px bg-white/[0.075]" />
            <div className="flex h-[38px] items-center gap-0.5 px-1 pl-3 text-[13px] text-[#e4e6eb]">
              <span className="flex-1">Zoom</span>
              <button
                aria-label="Reducir zoom"
                className="grid h-[29px] w-[29px] place-items-center rounded-md text-[#9aa0a6] hover:bg-[#35363a] hover:text-[#e8eaed]"
                onClick={() => onAction('zoom-out')}
                type="button"
              >
                <ZoomOut size={15} />
              </button>
              <button
                aria-label="Restablecer zoom"
                className="min-w-12 border-0 bg-transparent px-1 text-xs text-[#d7d9de] hover:text-white"
                onClick={() => onAction('zoom-reset')}
                type="button"
              >
                100%
              </button>
              <button
                aria-label="Aumentar zoom"
                className="grid h-[29px] w-[29px] place-items-center rounded-md text-[#9aa0a6] hover:bg-[#35363a] hover:text-[#e8eaed]"
                onClick={() => onAction('zoom-in')}
                type="button"
              >
                <ZoomIn size={15} />
              </button>
            </div>
            <div className="mx-2 my-1.5 h-px bg-white/[0.075]" />
            {[
              { id: 'settings', label: 'Configuración', icon: Settings },
              { id: 'devtools', label: 'Herramientas de desarrollador', icon: Wrench },
              { id: 'about', label: 'Acerca del navegador', icon: CircleHelp },
              { id: 'extensions', label: 'Extensiones', icon: Settings }
            ].map(({ id, label, icon: Icon }) => (
              <button
                className="flex h-[37px] w-full items-center gap-3 rounded-lg border-0 bg-transparent px-[11px] text-left text-[13px] text-[#e4e6eb] hover:bg-[#3a3b3f]"
                key={id}
                onClick={() => {
                  setOpen(false)
                  onOpenChange(false)
                  onAction(id)
                }}
                type="button"
              >
                <Icon size={16} />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

export default BrowserMenu
