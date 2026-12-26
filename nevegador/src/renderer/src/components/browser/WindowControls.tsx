import { Copy, Minus, Square, X } from 'lucide-react'

interface WindowControlsProps {
  maximized: boolean
  onMinimize: () => void
  onToggleMaximize: () => void
  onClose: () => void
}

function WindowControls({
  maximized,
  onMinimize,
  onToggleMaximize,
  onClose
}: WindowControlsProps): React.JSX.Element {
  return (
    <div aria-label="Controles de ventana" className="flex h-[var(--tab-strip-height)] flex-none items-stretch">
      <button aria-label="Minimizar" className="grid w-[46px] place-items-center border-0 bg-transparent text-[#b7bac0] transition hover:bg-[#35363a] hover:text-[#f1f3f4] active:bg-[#242528] [-webkit-app-region:no-drag]" onClick={onMinimize} type="button">
        <Minus size={15} />
      </button>
      <button
        aria-label={maximized ? 'Restaurar' : 'Maximizar'}
        className="grid w-[46px] place-items-center border-0 bg-transparent text-[#b7bac0] transition hover:bg-[#35363a] hover:text-[#f1f3f4] active:bg-[#242528] [-webkit-app-region:no-drag]"
        onClick={onToggleMaximize}
        type="button"
      >
        {maximized ? <Copy size={13} /> : <Square size={13} />}
      </button>
      <button
        aria-label="Cerrar ventana"
        className="grid w-[46px] place-items-center border-0 bg-transparent text-[#b7bac0] transition hover:bg-[#c42b1c] hover:text-white active:bg-[#a52217] [-webkit-app-region:no-drag]"
        onClick={onClose}
        type="button"
      >
        <X size={15} />
      </button>
    </div>
  )
}

export default WindowControls
