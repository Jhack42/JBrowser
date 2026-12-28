import { ChevronDown } from 'lucide-react'
import type { BrowserWorkspace } from '../../../../preload/types'

interface WorkspaceSwitcherProps {
  activeWorkspace: BrowserWorkspace | null
  onError: (message: string) => void
}

function WorkspaceSwitcher({
  activeWorkspace,
  onError
}: WorkspaceSwitcherProps): React.JSX.Element {
  const openMenu = (button: HTMLButtonElement): void => {
    const bounds = button.getBoundingClientRect()
    void window.browser
      .openWorkspaceMenu({
        x: bounds.x,
        y: bounds.y,
        width: bounds.width,
        height: bounds.height
      })
      .catch((error: unknown) =>
        onError(error instanceof Error ? error.message : 'No se pudo abrir el menú de espacios.')
      )
  }

  return (
    <button
      aria-label="Cambiar espacio"
      className="flex h-8 max-w-[190px] items-center gap-2 rounded-lg px-2 text-[12px] text-[#e8eaed] transition hover:bg-[#35363a]"
      onClick={(event) => openMenu(event.currentTarget)}
      type="button"
    >
      <span
        aria-hidden="true"
        className="h-[11px] w-[11px] flex-none rounded-[4px]"
        style={{ backgroundColor: activeWorkspace?.color ?? '#818cf8' }}
      />
      <span className="truncate">{activeWorkspace?.name ?? 'Espacios'}</span>
      <ChevronDown className="flex-none text-[#9aa0a6]" size={14} />
    </button>
  )
}

export default WorkspaceSwitcher
