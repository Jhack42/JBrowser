import { useEffect, useState } from 'react'
import type { BrowserHomeShortcut } from '../../../../../preload/types'
import { getBookmarks, onBookmarksUpdated } from '../services/home-service'

export function useHomePage(): {
  bookmarks: BrowserHomeShortcut[]
  error: string
  setError: (message: string) => void
} {
  const [bookmarks, setBookmarks] = useState<BrowserHomeShortcut[]>([])
  const [error, setError] = useState('')

  useEffect(() => {
    let receivedUpdate = false
    const unsubscribe = onBookmarksUpdated((updatedBookmarks) => {
      receivedUpdate = true
      setBookmarks(updatedBookmarks)
    })

    void getBookmarks()
      .then((savedBookmarks) => {
        if (!receivedUpdate) setBookmarks(savedBookmarks)
      })
      .catch((cause: unknown) => {
        setError(
          cause instanceof Error ? cause.message : 'No se pudieron cargar los accesos directos.'
        )
      })

    return unsubscribe
  }, [])

  return { bookmarks, error, setError }
}
