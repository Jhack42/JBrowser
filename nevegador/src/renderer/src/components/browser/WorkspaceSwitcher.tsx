import { Check, ChevronDown, Layers3, Pencil, Plus, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import type { BrowserWorkspace, BrowserWorkspaceInput } from '../../../../preload/types'

interface WorkspaceSwitcherProps {
  workspaces: BrowserWorkspace[]
  activeWorkspace: BrowserWorkspace | null
  busy: boolean
  onSelect: (workspace: BrowserWorkspace) => void
  onCreate: (workspace: BrowserWorkspaceInput) => Promise<void>
  onUpdate: (id: string, workspace: BrowserWorkspaceInput) => Promise<void>
  onDelete: (workspace: BrowserWorkspace) => Promise<void>
  onError: (message: string) => void
}

const workspaceColors = [
  '#818cf8',
  '#60a5fa',
  '#34d399',
  '#fbbf24',
  '#fb7185',
  '#c084fc',
  '#22d3ee',
  '#f97316'
]

function WorkspaceSwitcher({
  workspaces,
  activeWorkspace,
  busy,
  onSelect,
  onCreate,
  onUpdate,
  onDelete,
  onError
}: WorkspaceSwitcherProps): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<BrowserWorkspace | null>(null)
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const [color, setColor] = useState(workspaceColors[0])

  const startCreate = (): void => {
    setName('')
    setColor(workspaceColors[0])
    setCreating(true)
    setEditing(null)
  }

  const startEdit = (workspace: BrowserWorkspace): void => {
    setName(workspace.name)
    setColor(workspace.color)
    setEditing(workspace)
    setCreating(false)
  }

  const closeForm = (): void => {
    setCreating(false)
    setEditing(null)
  }

  const save = async (): Promise<void> => {
    const form = { name: name.trim(), color, themeId: editing?.themeId ?? 'default' }
    if (!form.name) {
      onError('Escribe un nombre para el espacio.')
      return
    }
    try {
      if (editing) await onUpdate(editing.id, form)
      else await onCreate(form)
      closeForm()
      setOpen(false)
    } catch (error) {
      onError(error instanceof Error ? error.message : 'No se pudo guardar el espacio.')
    }
  }

  return (
    <div className="relative flex-none">
      <button
        aria-expanded={open}
        aria-label="Cambiar espacio"
        className="flex h-8 max-w-[190px] items-center gap-2 rounded-lg px-2 text-[12px] text-[#e8eaed] transition hover:bg-[#35363a]"
        onClick={() => setOpen((current) => !current)}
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
      {open && (
        <>
          <button
            aria-label="Cerrar espacios"
            className="fixed inset-0 z-10 cursor-default border-0 bg-transparent"
            onClick={() => {
              setOpen(false)
              closeForm()
            }}
            type="button"
          />
          <div className="absolute top-[38px] left-0 z-20 w-[280px] rounded-xl border border-[#414247] bg-[#252629] p-2 shadow-[0_12px_36px_rgba(0,0,0,0.45)]">
            <div className="px-2 pb-2 pt-1 text-[11px] font-medium uppercase tracking-wide text-[#8d9198]">
              Tus espacios
            </div>
            <div className="grid gap-1">
              {workspaces.map((workspace) => (
                <div className="flex items-center gap-1" key={workspace.id}>
                  <button
                    className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-lg px-2 text-left text-[13px] text-[#e8eaed] hover:bg-[#35363a]"
                    disabled={busy}
                    onClick={() => {
                      setOpen(false)
                      onSelect(workspace)
                    }}
                    type="button"
                  >
                    <span
                      aria-hidden="true"
                      className="h-2.5 w-2.5 flex-none rounded-full"
                      style={{ backgroundColor: workspace.color }}
                    />
                    <span className="flex-1 truncate">{workspace.name}</span>
                    {activeWorkspace?.id === workspace.id && (
                      <Check className="text-[#a5b4fc]" size={15} />
                    )}
                  </button>
                  <button
                    aria-label={`Editar ${workspace.name}`}
                    className="grid h-8 w-8 flex-none place-items-center rounded-lg text-[#9aa0a6] hover:bg-[#35363a] hover:text-white"
                    onClick={() => startEdit(workspace)}
                    type="button"
                  >
                    <Pencil size={14} />
                  </button>
                  {!workspace.isDefault && (
                    <button
                      aria-label={`Eliminar ${workspace.name}`}
                      className="grid h-8 w-8 flex-none place-items-center rounded-lg text-[#9aa0a6] hover:bg-[#4a2d32] hover:text-[#ffb4ab]"
                      onClick={() => {
                        void onDelete(workspace).catch((error: unknown) =>
                          onError(
                            error instanceof Error
                              ? error.message
                              : 'No se pudo eliminar el espacio.'
                          )
                        )
                      }}
                      type="button"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              ))}
            </div>
            {workspaces.length === 0 && (
              <p className="px-2 py-2 text-xs leading-5 text-[#9aa0a6]">
                Inicia sesión desde la página principal para guardar espacios en tu cuenta.
              </p>
            )}
            {workspaces.length > 0 && (
              <>
                <div className="my-2 h-px bg-white/[0.08]" />
                <button
                  className="flex h-9 w-full items-center gap-2 rounded-lg px-2 text-left text-[13px] text-[#cbd2ff] hover:bg-[#35363a]"
                  onClick={startCreate}
                  type="button"
                >
                  <Plus size={16} />
                  Crear un espacio
                </button>
              </>
            )}
          </div>
        </>
      )}
      {(creating || editing) && (
        <div className="fixed inset-0 z-40 grid place-items-center bg-black/55 p-4">
          <section
            aria-labelledby="workspace-form-title"
            aria-modal="true"
            className="w-full max-w-[360px] rounded-2xl border border-[#414247] bg-[#202124] p-5 shadow-2xl"
            role="dialog"
          >
            <div className="mb-1 flex items-center justify-between">
              <h2 className="text-[17px] font-semibold text-[#f1f3f4]" id="workspace-form-title">
                {editing ? 'Editar espacio' : 'Crear un espacio'}
              </h2>
              <button
                aria-label="Cerrar"
                className="grid h-8 w-8 place-items-center rounded-lg text-[#9aa0a6] hover:bg-[#35363a]"
                onClick={closeForm}
                type="button"
              >
                <X size={17} />
              </button>
            </div>
            <p className="mb-4 text-[12px] leading-5 text-[#9aa0a6]">
              Organiza tus pestañas y sesiones por actividad.
            </p>
            <label className="mb-3 block text-[12px] text-[#bdc1c6]" htmlFor="workspace-name">
              Nombre del espacio
            </label>
            <input
              autoFocus
              className="mb-4 h-10 w-full rounded-lg border border-[#414247] bg-[#17181a] px-3 text-[13px] text-white outline-none focus:border-[#9ab4ff]"
              id="workspace-name"
              maxLength={100}
              onChange={(event) => setName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') void save()
                if (event.key === 'Escape') closeForm()
              }}
              placeholder="Ej. Estudio, Películas..."
              value={name}
            />
            <div className="mb-2 flex items-center gap-2 text-[12px] text-[#bdc1c6]">
              <Layers3 size={14} />
              Color del espacio
            </div>
            <div className="mb-5 flex flex-wrap gap-2">
              {workspaceColors.map((workspaceColor) => (
                <button
                  aria-label={`Color ${workspaceColor}`}
                  aria-pressed={color.toLowerCase() === workspaceColor.toLowerCase()}
                  className={`grid h-8 w-8 place-items-center rounded-lg border ${color.toLowerCase() === workspaceColor.toLowerCase() ? 'border-white' : 'border-transparent'}`}
                  key={workspaceColor}
                  onClick={() => setColor(workspaceColor)}
                  style={{ backgroundColor: workspaceColor }}
                  type="button"
                >
                  {color.toLowerCase() === workspaceColor.toLowerCase() && (
                    <Check className="text-[#17181a]" size={16} />
                  )}
                </button>
              ))}
            </div>
            <div className="flex justify-end gap-2">
              <button
                className="h-9 rounded-lg px-3 text-[13px] text-[#bdc1c6] hover:bg-[#35363a]"
                onClick={closeForm}
                type="button"
              >
                Cancelar
              </button>
              <button
                className="h-9 rounded-lg bg-[#535967] px-4 text-[13px] text-white transition hover:bg-[#646d80] disabled:opacity-50"
                disabled={busy || !name.trim()}
                onClick={() => void save()}
                type="button"
              >
                {busy ? 'Guardando…' : editing ? 'Guardar cambios' : 'Crear espacio'}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}

export default WorkspaceSwitcher
