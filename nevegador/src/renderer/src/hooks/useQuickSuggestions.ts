import { useEffect, useState } from 'react'
import type { BrowserSearchSuggestion } from '../../../preload/types'

type SuggestionsGetter = (
  query: string,
  limit?: number
) => Promise<BrowserSearchSuggestion[]>

function useQuickSuggestions(
  query: string,
  getSuggestions: SuggestionsGetter,
  onError: (message: string) => void
): BrowserSearchSuggestion[] {
  const [state, setState] = useState({
    query: '',
    suggestions: [] as BrowserSearchSuggestion[]
  })
  const normalizedQuery = query.trim()

  useEffect(() => {
    let active = true
    if (!normalizedQuery) return

    const timer = window.setTimeout(() => {
      void getSuggestions(normalizedQuery, 8)
        .then((items) => {
          if (active) setState({ query: normalizedQuery, suggestions: items })
        })
        .catch((cause: unknown) => {
          if (active) {
            setState({ query: normalizedQuery, suggestions: [] })
            onError(
              cause instanceof Error
                ? cause.message
                : 'No se pudieron cargar las sugerencias rápidas.'
            )
          }
        })
    }, 180)

    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [getSuggestions, normalizedQuery, onError])

  return state.query === normalizedQuery ? state.suggestions : []
}

export default useQuickSuggestions
