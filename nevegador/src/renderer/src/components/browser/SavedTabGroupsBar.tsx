import { FolderOpen, Loader2, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { CSSProperties } from 'react'
import type { SavedTabGroup, TabGroupColor } from '../../../../preload/types'

interface SavedTabGroupsApi {
  getSavedTabGroups: () => Promise<SavedTabGroup[]>
  openSavedTabGroup: (groupId: string) => Promise<void>
  deleteSavedTabGroup: (groupId: string) => Promise<void>
  onSavedTabGroupsUpdated: (callback: () => void) => () => void
}

const groupColorValues: Record<TabGroupColor, string> = {
  gray: '#aeb3bd',
  blue: '#8ab4f8',
  red: '#f28b82',
  yellow: '#fdd663',
  green: '#81c995',
  pink: '#f6a6c1',
  purple: '#c58af9',
  cyan: '#78d9e8'
}

function SavedTabGroupsBar({
  onError,
  transparentBackground,
  api,
  homeOverlay = false,
  onVisibilityChange
}: {
  onError: (message: string) => void
  transparentBackground: boolean
  api: SavedTabGroupsApi
  homeOverlay?: boolean
  onVisibilityChange?: (visible: boolean) => void
}): React.JSX.Element | null {
  const [groups, setGroups] = useState<SavedTabGroup[]>([])
  const [busyGroupId, setBusyGroupId] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    let requestId = 0
    const loadGroups = (): void => {
      const currentRequestId = ++requestId
      void api
        .getSavedTabGroups()
        .then((savedGroups) => {
          if (active && currentRequestId === requestId) setGroups(savedGroups)
        })
        .catch((cause: unknown) => {
          if (active && currentRequestId === requestId) {
            onError(
              cause instanceof Error
                ? cause.message
                : 'No se pudieron cargar los grupos de pestañas guardados.'
            )
          }
        })
    }
    const unsubscribe = api.onSavedTabGroupsUpdated(loadGroups)
    loadGroups()
    return () => {
      active = false
      unsubscribe()
    }
  }, [api, onError])

  useEffect(() => {
    onVisibilityChange?.(groups.length > 0)
    return () => onVisibilityChange?.(false)
  }, [groups.length, onVisibilityChange])

  const openGroup = (groupId: string): void => {
    setBusyGroupId(groupId)
    void api
      .openSavedTabGroup(groupId)
      .catch((cause: unknown) =>
        onError(
          cause instanceof Error ? cause.message : 'No se pudo restaurar el grupo de pestañas.'
        )
      )
      .finally(() => setBusyGroupId(null))
  }

  const deleteGroup = (groupId: string): void => {
    setBusyGroupId(groupId)
    void api
      .deleteSavedTabGroup(groupId)
      .then(() => setGroups((current) => current.filter((group) => group.id !== groupId)))
      .catch((cause: unknown) =>
        onError(cause instanceof Error ? cause.message : 'No se pudo eliminar el grupo guardado.')
      )
      .finally(() => setBusyGroupId(null))
  }

  if (groups.length === 0) return null

  return (
    <section
      aria-label="Grupos de pestañas guardados"
      className={`${homeOverlay ? 'absolute inset-x-0 top-0 z-[2]' : ''} flex h-[30px] w-full flex-none items-center gap-1.5 overflow-x-auto border-t border-white/[0.04] px-3 [-webkit-app-region:no-drag] ${transparentBackground ? 'bg-transparent' : 'bg-[#17181a]'}`}
    >
      <div className="flex min-w-0 max-w-full items-center gap-1.5 overflow-x-auto">
        {groups.map((group) => {
          const busy = busyGroupId === group.id
          return (
            <article
              className="flex h-[28px] max-w-[190px] flex-none items-center overflow-hidden rounded-md border border-[color-mix(in_srgb,var(--group-color)_35%,transparent)] bg-[color-mix(in_srgb,var(--group-color)_17%,#171a22)] text-left text-[color-mix(in_srgb,var(--group-color)_78%,#f1f3f4)]"
              key={group.id}
              style={{ '--group-color': groupColorValues[group.color] } as CSSProperties}
            >
              <button
                aria-label={`Abrir grupo ${group.title}, ${group.tabs.length} pestañas`}
                className="flex h-full min-w-0 items-center gap-1.5 border-0 bg-transparent px-2 text-left text-[11px] font-medium transition hover:bg-white/[0.08] disabled:cursor-wait disabled:opacity-60"
                disabled={busyGroupId !== null}
                onClick={() => openGroup(group.id)}
                type="button"
              >
                {busy ? (
                  <Loader2 aria-hidden="true" className="h-3.5 w-3.5 flex-none animate-spin" />
                ) : (
                  <FolderOpen aria-hidden="true" className="h-3.5 w-3.5 flex-none" />
                )}
                <span className="truncate">{group.title}</span>
              </button>
              <button
                aria-label={`Eliminar grupo guardado ${group.title}`}
                className="grid h-full w-6 flex-none place-items-center border-0 border-l border-white/10 bg-transparent text-white/55 transition hover:bg-[#f28b82]/20 hover:text-[#ffb4ab] disabled:cursor-wait disabled:opacity-50"
                disabled={busyGroupId !== null}
                onClick={() => deleteGroup(group.id)}
                title="Eliminar grupo guardado"
                type="button"
              >
                <Trash2 aria-hidden="true" size={12} />
              </button>
            </article>
          )
        })}
      </div>
    </section>
  )
}

export default SavedTabGroupsBar
