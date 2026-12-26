import { useCallback, useEffect, useState } from 'react'
import type {
  HomePresentationCollection,
  HomeDynamicWallpaperUpdate,
  HomePresentationSettings,
  HomePresentationState
} from '../../../../../preload/types'

export function useHomePresentations(): {
  state: HomePresentationState | null
  busy: boolean
  error: string
  chooseFolder: () => Promise<void>
  refreshFolder: () => Promise<void>
  setSettings: (settings: HomePresentationSettings) => Promise<void>
  chooseWallpaperFiles: () => Promise<void>
  addDroppedWallpapers: (files: File[]) => Promise<void>
  addRemoteWallpaper: (url: string, name: string) => Promise<void>
  addPresentationWallpaper: (
    source: 'folder' | 'collection',
    collectionId?: string
  ) => Promise<void>
  removeWallpaper: (id: string) => Promise<void>
  selectWallpaper: (id: string | null) => Promise<void>
  updateWallpaper: (id: string, updates: HomeDynamicWallpaperUpdate) => Promise<void>
  createCollection: (name: string, description: string) => Promise<void>
  updateCollection: (id: string, name: string, description: string) => Promise<void>
  deleteCollection: (id: string) => Promise<void>
  addImages: (id: string) => Promise<void>
  removeImage: (collectionId: string, imageId: string) => Promise<void>
  reorderImages: (collectionId: string, imageIds: string[]) => Promise<void>
  clearError: () => void
  reportError: (message: string) => void
} {
  const [state, setState] = useState<HomePresentationState | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const run = useCallback(
    async (operation: () => Promise<HomePresentationState>): Promise<void> => {
      setBusy(true)
      setError('')
      try {
        setState(await operation())
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : 'No se pudo actualizar la presentación.')
      } finally {
        setBusy(false)
      }
    },
    []
  )

  useEffect(() => {
    let active = true
    const refresh = (): void => {
      void window.browserHome
        .getPresentations()
        .then((result) => {
          if (active) setState(result)
        })
        .catch((cause: unknown) => {
          if (active) {
            setError(
              cause instanceof Error
                ? cause.message
                : 'No se pudieron actualizar las presentaciones.'
            )
          }
        })
    }
    const unsubscribe = window.browserHome.onPresentationsUpdated(refresh)
    refresh()
    return () => {
      active = false
      unsubscribe()
    }
  }, [])

  const chooseFolder = useCallback(
    () => run(() => window.browserHome.choosePresentationFolder()),
    [run]
  )
  const refreshFolder = useCallback(
    () => run(() => window.browserHome.refreshPresentationFolder()),
    [run]
  )
  const setSettings = useCallback(
    (settings: HomePresentationSettings) =>
      run(() => window.browserHome.setPresentationSettings(settings)),
    [run]
  )
  const chooseWallpaperFiles = useCallback(
    () => run(() => window.browserHome.chooseDynamicWallpaperFiles()),
    [run]
  )
  const addDroppedWallpapers = useCallback(
    (files: File[]) => run(() => window.browserHome.addDroppedDynamicWallpapers(files)),
    [run]
  )
  const addRemoteWallpaper = useCallback(
    (url: string, name: string) => run(() => window.browserHome.addRemoteWallpaper(url, name)),
    [run]
  )
  const addPresentationWallpaper = useCallback(
    (source: 'folder' | 'collection', collectionId?: string) =>
      run(() => window.browserHome.addPresentationWallpaper(source, collectionId)),
    [run]
  )
  const removeWallpaper = useCallback(
    (id: string) => run(() => window.browserHome.removeDynamicWallpaper(id)),
    [run]
  )
  const selectWallpaper = useCallback(
    (id: string | null) => run(() => window.browserHome.setActiveDynamicWallpaper(id)),
    [run]
  )
  const updateWallpaper = useCallback(
    (id: string, updates: HomeDynamicWallpaperUpdate) =>
      run(() => window.browserHome.updateDynamicWallpaper(id, updates)),
    [run]
  )
  const createCollection = useCallback(
    (name: string, description: string) =>
      run(() => window.browserHome.createPresentationCollection(name, description)),
    [run]
  )
  const updateCollection = useCallback(
    (id: string, name: string, description: string) =>
      run(() => window.browserHome.updatePresentationCollection(id, name, description)),
    [run]
  )
  const deleteCollection = useCallback(
    (id: string) => run(() => window.browserHome.deletePresentationCollection(id)),
    [run]
  )
  const addImages = useCallback(
    (id: string) => run(() => window.browserHome.addPresentationImages(id)),
    [run]
  )
  const removeImage = useCallback(
    (collectionId: string, imageId: string) =>
      run(() => window.browserHome.removePresentationImage(collectionId, imageId)),
    [run]
  )
  const reorderImages = useCallback(
    (collectionId: string, imageIds: string[]) =>
      run(() => window.browserHome.reorderPresentationImages(collectionId, imageIds)),
    [run]
  )

  return {
    state,
    busy,
    error,
    chooseFolder,
    refreshFolder,
    setSettings,
    chooseWallpaperFiles,
    addDroppedWallpapers,
    addRemoteWallpaper,
    addPresentationWallpaper,
    removeWallpaper,
    selectWallpaper,
    updateWallpaper,
    createCollection,
    updateCollection,
    deleteCollection,
    addImages,
    removeImage,
    reorderImages,
    clearError: useCallback(() => setError(''), []),
    reportError: setError
  }
}

export function getPresentationImages(state: HomePresentationState | null): {
  source: 'folder' | 'collection'
  collectionId?: string
  images: HomePresentationCollection['images']
} | null {
  if (!state || state.settings.source === 'none') return null
  if (state.settings.source === 'folder') {
    return { source: 'folder', images: state.folderImages }
  }
  const collection = state.collections.find((item) => item.id === state.settings.collectionId)
  return collection
    ? { source: 'collection', collectionId: collection.id, images: collection.images }
    : null
}
