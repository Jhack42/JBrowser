import { FolderOpen, Loader2, Trash2 } from 'lucide-react'
import type { SavedTabGroup } from '../../../../../preload/types'

interface HomeSavedTabGroupsProps {
  groups: SavedTabGroup[]
  busyGroupId: string | null
  onOpen: (groupId: string) => void
  onDelete: (groupId: string) => void
}

function HomeSavedTabGroups({
  groups,
  busyGroupId,
  onOpen,
  onDelete
}: HomeSavedTabGroupsProps): React.JSX.Element | null {
  if (groups.length === 0) return null

  return (
    <section
      aria-label="Grupos de pestañas guardados"
      className="mt-5 w-full max-w-[660px] text-left"
    >
      <h2 className="mb-2 px-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-white/65">
        Grupos guardados
      </h2>
      <div className="flex max-w-full gap-2.5 overflow-x-auto pb-2">
        {groups.map((group) => {
          const busy = busyGroupId === group.id
          return (
            <article
              className="flex w-[205px] flex-none items-stretch overflow-hidden rounded-xl border border-white/15 bg-[#111622]/55 text-left shadow-[0_8px_24px_rgba(0,0,0,0.12)] backdrop-blur-xl"
              key={group.id}
            >
              <button
                aria-label={`Abrir grupo ${group.title}, ${group.tabs.length} pestañas`}
                className="min-w-0 flex-1 px-3 py-2.5 text-left transition hover:bg-white/[0.08] disabled:cursor-wait disabled:opacity-60"
                disabled={busyGroupId !== null}
                onClick={() => onOpen(group.id)}
                type="button"
              >
                <span className="flex items-center gap-2 text-xs font-semibold text-white/90">
                  {busy ? (
                    <Loader2 aria-hidden="true" className="h-4 w-4 flex-none animate-spin" />
                  ) : (
                    <FolderOpen
                      aria-hidden="true"
                      className={`h-4 w-4 flex-none color-${group.color}`}
                      style={{ color: 'var(--group-color)' }}
                    />
                  )}
                  <span className="truncate">{group.title}</span>
                </span>
                <span className="mt-1 block truncate text-[10px] text-white/55">
                  {group.tabs.length} {group.tabs.length === 1 ? 'pestaña' : 'pestañas'}
                  {group.tabs[0]?.title ? ` · ${group.tabs[0].title}` : ''}
                </span>
              </button>
              <button
                aria-label={`Eliminar grupo guardado ${group.title}`}
                className="grid w-9 flex-none place-items-center border-0 border-l border-white/10 bg-transparent text-white/45 transition hover:bg-[#f28b82]/15 hover:text-[#ffb4ab] disabled:cursor-wait disabled:opacity-50"
                disabled={busyGroupId !== null}
                onClick={() => onDelete(group.id)}
                title="Eliminar grupo guardado"
                type="button"
              >
                <Trash2 aria-hidden="true" size={14} />
              </button>
            </article>
          )
        })}
      </div>
    </section>
  )
}

export default HomeSavedTabGroups
