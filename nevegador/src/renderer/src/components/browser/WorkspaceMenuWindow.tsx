import { Check, Layers3, Pencil, Plus, Trash2, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { BrowserWorkspace, BrowserWorkspaceInput } from '../../../../preload/types'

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

function WorkspaceMenuWindow(): React.JSX.Element {
  const [workspaces, setWorkspaces] = useState<BrowserWorkspace[]>([])
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState<BrowserWorkspace | null>(null)
  const [creating, setCreating] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [color, setColor] = useState(workspaceColors[0])
  const panelRef = useRef<HTMLElement>(null)

  const closeMenu = (): void => {
    void window.browser.closeWorkspaceMenu().catch((cause: unknown) => {
      setError(cause instanceof Error ? cause.message : 'No se pudo cerrar el menú de espacios.')
    })
  }

  const loadWorkspaces = async (): Promise<void> => {
    setError('')
    try {
      const [available, organization] = await Promise.all([
        window.browser.getWorkspaces(),
        window.browser.getTabs()
      ])
      setWorkspaces(available)
      setActiveWorkspaceId(organization.workspaceId)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudieron cargar los espacios.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void Promise.resolve().then(loadWorkspaces)
  }, [])

  useEffect(() => {
    const panel = panelRef.current
    if (!panel) return
    const frame = requestAnimationFrame(() => {
      void window.browser.resizeWorkspaceMenu(Math.min(480, panel.scrollHeight)).catch((cause) =>
        setError(
          cause instanceof Error ? cause.message : 'No se pudo ajustar el menú de espacios.'
        )
      )
    })
    return () => cancelAnimationFrame(frame)
  }, [confirmDelete, creating, editing, error, loading, workspaces])

  const startCreate = (): void => {
    setName('')
    setColor(workspaceColors[0])
    setEditing(null)
    setCreating(true)
    setConfirmDelete(null)
  }

  const startEdit = (workspace: BrowserWorkspace): void => {
    setName(workspace.name)
    setColor(workspace.color)
    setEditing(workspace)
    setCreating(false)
    setConfirmDelete(null)
  }

  const save = async (): Promise<void> => {
    const workspace: BrowserWorkspaceInput = {
      name: name.trim(),
      color,
      themeId: editing?.themeId ?? 'default'
    }
    if (!workspace.name) {
      setError('Escribe un nombre para el espacio.')
      return
    }
    setBusy(true)
    setError('')
    try {
      if (editing) {
        await window.browser.updateWorkspace(editing.id, workspace)
      } else {
        const created = await window.browser.createWorkspace(workspace)
        await window.browser.switchWorkspace(created.id)
        closeMenu()
        return
      }
      setEditing(null)
      setCreating(false)
      await loadWorkspaces()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo guardar el espacio.')
    } finally {
      setBusy(false)
    }
  }

  const selectWorkspace = async (workspace: BrowserWorkspace): Promise<void> => {
    if (busy || workspace.id === activeWorkspaceId) {
      closeMenu()
      return
    }
    setBusy(true)
    setError('')
    try {
      await window.browser.switchWorkspace(workspace.id)
      closeMenu()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo cambiar de espacio.')
      setBusy(false)
    }
  }

  const deleteWorkspace = async (workspace: BrowserWorkspace): Promise<void> => {
    if (workspace.isDefault) return
    setBusy(true)
    setError('')
    try {
      if (workspace.id === activeWorkspaceId) {
        const fallback = workspaces.find((item) => item.isDefault)
        if (!fallback) throw new Error('No se encontró el espacio predeterminado.')
        await window.browser.switchWorkspace(fallback.id)
      }
      await window.browser.deleteWorkspace(workspace.id)
      await loadWorkspaces()
      setConfirmDelete(null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo eliminar el espacio.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="workspace-menu-panel" ref={panelRef}>
      {creating || editing ? (
        <>
          <div className="mb-1 flex items-center justify-between">
            <h2 className="text-[15px] font-semibold text-[#f1f3f4]">
              {editing ? 'Editar espacio' : 'Crear un espacio'}
            </h2>
            <button
              aria-label="Volver a los espacios"
              className="grid h-8 w-8 place-items-center rounded-lg text-[#9aa0a6] hover:bg-[#35363a]"
              onClick={() => {
                setCreating(false)
                setEditing(null)
              }}
              type="button"
            >
              <X size={16} />
            </button>
          </div>
          <p className="mb-3 text-[11px] leading-4 text-[#9aa0a6]">
            Organiza tus pestañas y sesiones por actividad.
          </p>
          <label className="mb-1.5 block text-[11px] text-[#bdc1c6]" htmlFor="workspace-name">
            Nombre del espacio
          </label>
          <input
            autoFocus
            className="mb-3 h-9 w-full rounded-lg border border-[#414247] bg-[#17181a] px-3 text-[12px] text-white outline-none focus:border-[#9ab4ff]"
            id="workspace-name"
            maxLength={100}
            onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') void save()
              if (event.key === 'Escape') {
                setCreating(false)
                setEditing(null)
              }
            }}
            placeholder="Ej. Estudio, Películas..."
            value={name}
          />
          <div className="mb-1.5 flex items-center gap-2 text-[11px] text-[#bdc1c6]">
            <Layers3 size={13} />
            Color del espacio
          </div>
          <div className="mb-4 flex flex-wrap gap-1.5">
            {workspaceColors.map((workspaceColor) => (
              <button
                aria-label={`Color ${workspaceColor}`}
                aria-pressed={color.toLowerCase() === workspaceColor.toLowerCase()}
                className={`grid h-7 w-7 place-items-center rounded-lg border ${color.toLowerCase() === workspaceColor.toLowerCase() ? 'border-white' : 'border-transparent'}`}
                key={workspaceColor}
                onClick={() => setColor(workspaceColor)}
                style={{ backgroundColor: workspaceColor }}
                type="button"
              >
                {color.toLowerCase() === workspaceColor.toLowerCase() && (
                  <Check className="text-[#17181a]" size={14} />
                )}
              </button>
            ))}
          </div>
          <div className="flex justify-end gap-2">
            <button
              className="h-8 rounded-lg px-3 text-[12px] text-[#bdc1c6] hover:bg-[#35363a]"
              onClick={() => {
                setCreating(false)
                setEditing(null)
              }}
              type="button"
            >
              Cancelar
            </button>
            <button
              className="h-8 rounded-lg bg-[#535967] px-3 text-[12px] text-white transition hover:bg-[#646d80] disabled:opacity-50"
              disabled={busy || !name.trim()}
              onClick={() => void save()}
              type="button"
            >
              {busy ? 'Guardando…' : editing ? 'Guardar' : 'Crear espacio'}
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="px-2 pb-2 pt-1 text-[10px] font-medium uppercase tracking-wide text-[#8d9198]">
            Tus espacios
          </div>
          {loading ? (
            <p className="px-2 py-2 text-xs text-[#9aa0a6]">Cargando espacios…</p>
          ) : workspaces.length ? (
            <div className="grid gap-1">
              {workspaces.map((workspace) => (
                <div className="flex items-center gap-1" key={workspace.id}>
                  <button
                    className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-lg px-2 text-left text-[12px] text-[#e8eaed] hover:bg-[#35363a] disabled:opacity-60"
                    disabled={busy}
                    onClick={() => void selectWorkspace(workspace)}
                    type="button"
                  >
                    <span
                      aria-hidden="true"
                      className="h-2.5 w-2.5 flex-none rounded-full"
                      style={{ backgroundColor: workspace.color }}
                    />
                    <span className="flex-1 truncate">{workspace.name}</span>
                    {activeWorkspaceId === workspace.id && (
                      <Check className="text-[#a5b4fc]" size={14} />
                    )}
                  </button>
                  <button
                    aria-label={`Editar ${workspace.name}`}
                    className="grid h-8 w-8 flex-none place-items-center rounded-lg text-[#9aa0a6] hover:bg-[#35363a] hover:text-white"
                    onClick={() => startEdit(workspace)}
                    type="button"
                  >
                    <Pencil size={13} />
                  </button>
                  {!workspace.isDefault &&
                    (confirmDelete === workspace.id ? (
                      <button
                        className="h-8 rounded-lg px-2 text-[10px] text-[#ffb4ab] hover:bg-[#4a2d32]"
                        disabled={busy}
                        onClick={() => void deleteWorkspace(workspace)}
                        type="button"
                      >
                        Confirmar
                      </button>
                    ) : (
                      <button
                        aria-label={`Eliminar ${workspace.name}`}
                        className="grid h-8 w-8 flex-none place-items-center rounded-lg text-[#9aa0a6] hover:bg-[#4a2d32] hover:text-[#ffb4ab]"
                        onClick={() => setConfirmDelete(workspace.id)}
                        type="button"
                      >
                        <Trash2 size={13} />
                      </button>
                    ))}
                </div>
              ))}
            </div>
          ) : (
            <p className="px-2 py-2 text-xs leading-5 text-[#9aa0a6]">
              Inicia sesión desde la página principal para guardar espacios en tu cuenta.
            </p>
          )}
          {workspaces.length > 0 && (
            <>
              <div className="my-2 h-px bg-white/[0.08]" />
              <button
                className="flex h-9 w-full items-center gap-2 rounded-lg px-2 text-left text-[12px] text-[#cbd2ff] hover:bg-[#35363a]"
                onClick={startCreate}
                type="button"
              >
                <Plus size={15} />
                Crear un espacio
              </button>
            </>
          )}
        </>
      )}
      {error && (
        <p className="mt-2 rounded-lg border border-[#f28b82]/30 bg-[#2b2021] px-2 py-1.5 text-[11px] leading-4 text-[#f2a29a]">
          {error}
        </p>
      )}
    </section>
  )
}

export default WorkspaceMenuWindow
