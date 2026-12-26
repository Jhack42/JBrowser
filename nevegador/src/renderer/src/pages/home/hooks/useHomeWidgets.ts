import { useCallback, useState } from 'react'
import { homeWidgetRegistry } from '../widgets/widget-registry'

const STORAGE_KEY = 'navegador.home.widgets'

function readEnabledWidgets(): { ids: string[]; error: string } {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (!stored) {
      return {
        ids: homeWidgetRegistry
          .filter((widget) => widget.enabledByDefault)
          .map((widget) => widget.id),
        error: ''
      }
    }
    const parsed: unknown = JSON.parse(stored)
    if (!Array.isArray(parsed) || parsed.some((id) => typeof id !== 'string')) {
      return { ids: [], error: 'La configuración de widgets no es válida.' }
    }
    return {
      ids: parsed.filter((id) => homeWidgetRegistry.some((widget) => widget.id === id)),
      error: ''
    }
  } catch (cause) {
    return {
      ids: [],
      error: cause instanceof Error ? cause.message : 'No se pudo leer la configuración de widgets.'
    }
  }
}

export function useHomeWidgets(): {
  enabledIds: string[]
  toggleWidget: (id: string, enabled: boolean) => void
  error: string
} {
  const [initial] = useState(readEnabledWidgets)
  const [enabledIds, setEnabledIds] = useState(initial.ids)
  const [error, setError] = useState(initial.error)

  const toggleWidget = useCallback(
    (id: string, enabled: boolean): void => {
      if (!homeWidgetRegistry.some((widget) => widget.id === id)) return
      const next = enabled
        ? [...new Set([...enabledIds, id])]
        : enabledIds.filter((enabledId) => enabledId !== id)
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
        setEnabledIds(next)
        setError('')
      } catch (cause) {
        setError(
          cause instanceof Error ? cause.message : 'No se pudo guardar la preferencia del widget.'
        )
      }
    },
    [enabledIds]
  )

  return { enabledIds, toggleWidget, error }
}
