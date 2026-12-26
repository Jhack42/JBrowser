import { randomUUID } from 'crypto'
import { nativeImage } from 'electron'
import { copyFile, lstat, mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'fs/promises'
import { basename, extname, join, resolve } from 'path'
import type {
  HomePresentationImage,
  HomePresentationImageData,
  HomeDynamicWallpaper,
  HomeDynamicWallpaperKind,
  HomeDynamicWallpaperSettings,
  HomePresentationSettings,
  HomePresentationState
} from '../../preload/types'

const DATA_FILE = 'home-presentations.json'
const MEDIA_DIRECTORY = 'home-presentations'
const WALLPAPER_DIRECTORY = 'home-wallpapers'
const MAX_IMAGE_SIZE = 25 * 1024 * 1024
const MAX_VIDEO_SIZE = 1024 * 1024 * 1024
const MAX_COLLECTIONS = 50
const MAX_IMAGES_PER_COLLECTION = 500
const MAX_FOLDER_IMAGES = 10_000
const IMAGE_TYPES: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif'
}
const VALID_INTERVALS = new Set([5, 10, 30, 60, 300, 600])
const DYNAMIC_IMAGE_TYPES: Record<string, string> = {
  ...IMAGE_TYPES,
  '.gif': 'image/gif'
}
const DYNAMIC_VIDEO_TYPES: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.ogv': 'video/ogg',
  '.m4v': 'video/mp4',
  '.mov': 'video/quicktime'
}
const DEFAULT_WALLPAPER_SETTINGS: HomeDynamicWallpaperSettings = {
  fit: 'cover',
  volume: 50,
  muted: true,
  autoplay: true,
  loop: true,
  dim: 32,
  blur: 0,
  speed: 1,
  pauseWhenMinimized: true,
  pauseWhenInactive: true,
  tabPlaybackMode: 'resume',
  nonHomePlayback: 'mute-pause',
  interactive: false,
  transition: 'fade',
  intervalSeconds: 10,
  order: 'sequential'
}

function isValidInterval(value: unknown): value is HomePresentationSettings['intervalSeconds'] {
  return typeof value === 'number' && VALID_INTERVALS.has(value)
}

interface StoredImage extends HomePresentationImage {
  extension: string
}

interface StoredCollection {
  id: string
  name: string
  description: string
  images: StoredImage[]
}

interface StoredState {
  settings: HomePresentationSettings
  folderPath: string | null
  collections: StoredCollection[]
  wallpapers: HomeDynamicWallpaper[]
  activeWallpaperId: string | null
}

const DEFAULT_SETTINGS: HomePresentationSettings = {
  source: 'none',
  collectionId: null,
  intervalSeconds: 10,
  order: 'sequential',
  transition: 'fade',
  fit: 'cover',
  dim: 32,
  autoplay: true
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function isStoredImage(value: unknown): value is StoredImage {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    /^[\da-f-]{36}$/i.test(value.id) &&
    typeof value.name === 'string' &&
    typeof value.extension === 'string' &&
    Object.hasOwn(IMAGE_TYPES, value.extension)
  )
}

function validateStoredState(value: unknown): StoredState {
  if (!isRecord(value) || !Array.isArray(value.collections)) {
    throw new Error('El archivo de presentaciones está dañado.')
  }
  const settings = validateSettings(value.settings)
  if (value.folderPath !== null && typeof value.folderPath !== 'string') {
    throw new Error('La ruta de la carpeta de presentaciones está dañada.')
  }
  if (value.collections.length > MAX_COLLECTIONS) {
    throw new Error('El archivo de presentaciones contiene demasiadas colecciones.')
  }
  const collections = value.collections.map((item): StoredCollection => {
    if (
      !isRecord(item) ||
      typeof item.id !== 'string' ||
      !/^[\da-f-]{36}$/i.test(item.id) ||
      typeof item.name !== 'string' ||
      typeof item.description !== 'string' ||
      !Array.isArray(item.images) ||
      item.images.length > MAX_IMAGES_PER_COLLECTION ||
      !item.images.every(isStoredImage)
    ) {
      throw new Error('Una colección de presentaciones está dañada.')
    }
    return {
      id: item.id,
      name: item.name,
      description: item.description,
      images: item.images
    }
  })
  const wallpapers = Array.isArray(value.wallpapers)
    ? value.wallpapers.map((item) => validateWallpaper(item))
    : []
  if (wallpapers.length > 200) throw new Error('La biblioteca contiene demasiados fondos.')
  const activeWallpaperId =
    value.activeWallpaperId === null || value.activeWallpaperId === undefined
      ? null
      : typeof value.activeWallpaperId === 'string' &&
          wallpapers.some((wallpaper) => wallpaper.id === value.activeWallpaperId)
        ? value.activeWallpaperId
        : null

  return {
    settings,
    folderPath: value.folderPath,
    collections,
    wallpapers,
    activeWallpaperId
  }
}

function validateWallpaperSettings(value: unknown): HomeDynamicWallpaperSettings {
  if (!isRecord(value)) throw new Error('La configuración del fondo dinámico no es válida.')
  const settings = { ...DEFAULT_WALLPAPER_SETTINGS, ...value }
  if (
    (settings.fit !== 'cover' && settings.fit !== 'contain') ||
    typeof settings.volume !== 'number' ||
    !Number.isInteger(settings.volume) ||
    settings.volume < 0 ||
    settings.volume > 100 ||
    typeof settings.muted !== 'boolean' ||
    typeof settings.autoplay !== 'boolean' ||
    typeof settings.loop !== 'boolean' ||
    typeof settings.dim !== 'number' ||
    !Number.isInteger(settings.dim) ||
    settings.dim < 0 ||
    settings.dim > 80 ||
    typeof settings.blur !== 'number' ||
    !Number.isInteger(settings.blur) ||
    settings.blur < 0 ||
    settings.blur > 20 ||
    ![0.5, 0.75, 1, 1.25, 1.5, 2].includes(settings.speed as number) ||
    typeof settings.pauseWhenMinimized !== 'boolean' ||
    typeof settings.pauseWhenInactive !== 'boolean' ||
    (settings.tabPlaybackMode !== 'resume' &&
      settings.tabPlaybackMode !== 'restart' &&
      settings.tabPlaybackMode !== 'synchronize') ||
    (settings.nonHomePlayback !== 'continue-audio' &&
      settings.nonHomePlayback !== 'mute-continue' &&
      settings.nonHomePlayback !== 'mute-pause') ||
    typeof settings.interactive !== 'boolean' ||
    (settings.transition !== 'fade' && settings.transition !== 'ken-burns') ||
    !isValidInterval(settings.intervalSeconds) ||
    (settings.order !== 'sequential' && settings.order !== 'random')
  ) {
    throw new Error('La configuración del fondo dinámico no es válida.')
  }
  return settings as HomeDynamicWallpaperSettings
}

function validateWallpaper(value: unknown): HomeDynamicWallpaper {
  if (
    !isRecord(value) ||
    typeof value.id !== 'string' ||
    !/^[\da-f-]{36}$/i.test(value.id) ||
    (value.kind !== 'image' &&
      value.kind !== 'video' &&
      value.kind !== 'youtube' &&
      value.kind !== 'web' &&
      value.kind !== 'presentation') ||
    typeof value.name !== 'string' ||
    typeof value.description !== 'string' ||
    (value.assetId !== null && typeof value.assetId !== 'string') ||
    (value.url !== null && typeof value.url !== 'string')
  ) {
    throw new Error('Un fondo guardado no es válido.')
  }
  const assetId = value.assetId
  const id = value.id
  if (
    (value.kind === 'image' &&
      (typeof assetId !== 'string' ||
        assetId !== `${id}${extname(assetId).toLowerCase()}` ||
        !Object.hasOwn(DYNAMIC_IMAGE_TYPES, extname(assetId).toLowerCase()))) ||
    (value.kind === 'video' &&
      (typeof assetId !== 'string' ||
        assetId !== `${id}${extname(assetId).toLowerCase()}` ||
        !Object.hasOwn(DYNAMIC_VIDEO_TYPES, extname(assetId).toLowerCase()))) ||
    ((value.kind === 'youtube' || value.kind === 'web' || value.kind === 'presentation') &&
      assetId !== null) ||
    typeof value.name !== 'string' ||
    value.name.length > 100 ||
    typeof value.description !== 'string' ||
    value.description.length > 500
  ) {
    throw new Error('La ruta o el nombre de un fondo guardado no es válido.')
  }
  if (value.kind === 'youtube' || value.kind === 'web') {
    if (typeof value.url !== 'string') throw new Error('La URL de un fondo guardado no es válida.')
    let url: URL
    try {
      url = new URL(value.url)
    } catch {
      throw new Error('La URL de un fondo guardado no es válida.')
    }
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
      throw new Error('La URL de un fondo guardado no es segura.')
    }
    if (value.kind === 'youtube') {
      const host = url.hostname.toLowerCase().replace(/^www\./, '')
      const segments = url.pathname.split('/').filter(Boolean)
      const youtubeId =
        host === 'youtu.be'
          ? (segments[0] ?? '')
          : url.pathname === '/watch'
            ? (url.searchParams.get('v') ?? '')
            : ['shorts', 'embed', 'live'].includes(segments[0] ?? '')
              ? (segments[1] ?? '')
              : ''
      if (
        (host !== 'youtu.be' && host !== 'youtube.com' && host !== 'm.youtube.com') ||
        !/^[\w-]{11}$/.test(youtubeId)
      ) {
        throw new Error('El enlace de YouTube guardado no es válido.')
      }
    }
  } else if (value.url !== null) {
    throw new Error('Un fondo local no puede tener una URL externa.')
  }
  if (
    value.kind === 'presentation' &&
    value.presentationSource !== 'folder' &&
    value.presentationSource !== 'collection'
  ) {
    throw new Error('El origen de la presentación guardada no es válido.')
  }
  return {
    id: value.id,
    kind: value.kind as HomeDynamicWallpaperKind,
    name: value.name,
    description: value.description,
    assetId: value.assetId,
    url: value.url,
    settings: validateWallpaperSettings(value.settings),
    ...(value.presentationSource === 'folder' || value.presentationSource === 'collection'
      ? { presentationSource: value.presentationSource }
      : {}),
    ...(typeof value.presentationCollectionId === 'string'
      ? { presentationCollectionId: value.presentationCollectionId }
      : {})
  }
}

function validateCollectionText(name: unknown, description: unknown): void {
  if (
    typeof name !== 'string' ||
    !name.trim() ||
    name.trim().length > 100 ||
    typeof description !== 'string' ||
    description.length > 500
  ) {
    throw new Error('El nombre o la descripción de la colección no son válidos.')
  }
}

function validateSettings(value: unknown): HomePresentationSettings {
  if (!isRecord(value)) throw new Error('La configuración de presentación no es válida.')
  const { source, collectionId, intervalSeconds, order, transition, fit, dim, autoplay } = value
  if (
    (source !== 'none' && source !== 'folder' && source !== 'collection') ||
    (collectionId !== null && typeof collectionId !== 'string') ||
    !isValidInterval(intervalSeconds) ||
    (order !== 'sequential' && order !== 'random') ||
    (transition !== 'fade' && transition !== 'ken-burns') ||
    (fit !== 'cover' && fit !== 'contain') ||
    typeof dim !== 'number' ||
    !Number.isInteger(dim) ||
    dim < 0 ||
    dim > 80 ||
    typeof autoplay !== 'boolean'
  ) {
    throw new Error('La configuración de presentación no es válida.')
  }
  return { source, collectionId, intervalSeconds, order, transition, fit, dim, autoplay }
}

export class HomePresentationStore {
  private readonly dataPath: string
  private readonly mediaPath: string
  private readonly wallpaperPath: string
  private writeQueue: Promise<void> = Promise.resolve()

  constructor(userDataPath: string) {
    this.dataPath = join(userDataPath, DATA_FILE)
    this.mediaPath = join(userDataPath, MEDIA_DIRECTORY)
    this.wallpaperPath = join(userDataPath, WALLPAPER_DIRECTORY)
  }

  private async readStoredState(): Promise<StoredState> {
    try {
      return validateStoredState(JSON.parse(await readFile(this.dataPath, 'utf8')) as unknown)
    } catch (error) {
      if (isRecord(error) && error.code === 'ENOENT') {
        return {
          settings: { ...DEFAULT_SETTINGS },
          folderPath: null,
          collections: [],
          wallpapers: [],
          activeWallpaperId: null
        }
      }
      throw error
    }
  }

  private async writeStoredState(state: StoredState): Promise<void> {
    const temporaryPath = `${this.dataPath}.${process.pid}.tmp`
    await mkdir(this.mediaPath, { recursive: true })
    await writeFile(temporaryPath, JSON.stringify(state), 'utf8')
    await rename(temporaryPath, this.dataPath)
  }

  private mutate<T>(operation: (state: StoredState) => Promise<T> | T): Promise<T> {
    const result = this.writeQueue.then(async () => {
      const state = await this.readStoredState()
      const value = await operation(state)
      await this.writeStoredState(state)
      return value
    })
    this.writeQueue = result.then(
      () => undefined,
      () => undefined
    )
    return result
  }

  private async scanFolder(folderPath: string | null): Promise<{
    images: HomePresentationImage[]
    error: string | null
  }> {
    if (!folderPath) return { images: [], error: null }
    try {
      const entries = await readdir(folderPath, { withFileTypes: true })
      const images = entries
        .filter(
          (entry) => entry.isFile() && Object.hasOwn(IMAGE_TYPES, extname(entry.name).toLowerCase())
        )
        .map((entry) => ({ id: entry.name, name: entry.name }))
        .sort((left, right) => left.name.localeCompare(right.name))
        .slice(0, MAX_FOLDER_IMAGES)
      return { images, error: null }
    } catch (error) {
      if (isRecord(error) && error.code === 'ENOENT') {
        return { images: [], error: 'La carpeta seleccionada ya no está disponible.' }
      }
      return {
        images: [],
        error: error instanceof Error ? error.message : 'No se pudo leer la carpeta seleccionada.'
      }
    }
  }

  async getState(): Promise<HomePresentationState> {
    await this.writeQueue
    const stored = await this.readStoredState()
    const folder = await this.scanFolder(stored.folderPath)
    return {
      settings: { ...stored.settings },
      folderName: stored.folderPath ? basename(stored.folderPath) : null,
      folderImages: folder.images,
      folderError: folder.error,
      collections: stored.collections.map(({ id, name, description, images }) => ({
        id,
        name,
        description,
        images: images.map(({ id: imageId, name: imageName }) => ({
          id: imageId,
          name: imageName
        }))
      })),
      wallpapers: stored.wallpapers,
      activeWallpaperId: stored.activeWallpaperId
    }
  }

  async setFolder(folderPath: string): Promise<HomePresentationState> {
    const folderStat = await stat(folderPath)
    if (!folderStat.isDirectory()) throw new Error('Debes seleccionar una carpeta válida.')
    return this.mutate((state) => {
      state.folderPath = resolve(folderPath)
      state.settings.source = 'folder'
      return undefined
    }).then(() => this.getState())
  }

  async refreshFolder(): Promise<HomePresentationState> {
    return this.getState()
  }

  async setSettings(value: unknown): Promise<HomePresentationState> {
    const settings = validateSettings(value)
    return this.mutate((state) => {
      if (
        settings.source === 'collection' &&
        !state.collections.some((collection) => collection.id === settings.collectionId)
      ) {
        throw new Error('La colección seleccionada ya no existe.')
      }
      if (settings.source === 'folder' && !state.folderPath) {
        throw new Error('Primero selecciona una carpeta de imágenes.')
      }
      state.settings = settings
    }).then(() => this.getState())
  }

  async createCollection(name: unknown, description: unknown): Promise<HomePresentationState> {
    validateCollectionText(name, description)
    return this.mutate((state) => {
      if (state.collections.length >= MAX_COLLECTIONS) {
        throw new Error('Has alcanzado el límite de colecciones.')
      }
      state.collections.unshift({
        id: randomUUID(),
        name: (name as string).trim(),
        description: (description as string).trim(),
        images: []
      })
    }).then(() => this.getState())
  }

  async updateCollection(
    id: string,
    name: unknown,
    description: unknown
  ): Promise<HomePresentationState> {
    validateCollectionText(name, description)
    return this.mutate((state) => {
      const collection = this.findCollection(state, id)
      collection.name = (name as string).trim()
      collection.description = (description as string).trim()
    }).then(() => this.getState())
  }

  async deleteCollection(id: string): Promise<HomePresentationState> {
    return this.mutate(async (state) => {
      const collection = this.findCollection(state, id)
      await rm(join(this.mediaPath, collection.id), { recursive: true, force: true })
      state.collections = state.collections.filter((item) => item.id !== id)
      const dependentWallpapers = state.wallpapers
        .filter(
          (wallpaper) =>
            wallpaper.kind === 'presentation' &&
            wallpaper.presentationSource === 'collection' &&
            wallpaper.presentationCollectionId === id
        )
        .map((wallpaper) => wallpaper.id)
      state.wallpapers = state.wallpapers.filter(
        (wallpaper) => !dependentWallpapers.includes(wallpaper.id)
      )
      if (state.activeWallpaperId && dependentWallpapers.includes(state.activeWallpaperId)) {
        state.activeWallpaperId = null
      }
      if (state.settings.collectionId === id) {
        state.settings = { ...state.settings, source: 'none', collectionId: null }
      }
    }).then(() => this.getState())
  }

  async addImages(collectionId: string, sourcePaths: string[]): Promise<HomePresentationState> {
    if (!Array.isArray(sourcePaths) || sourcePaths.length > 500) {
      throw new Error('La selección de imágenes no es válida.')
    }
    return this.mutate(async (state) => {
      const collection = this.findCollection(state, collectionId)
      if (collection.images.length + sourcePaths.length > MAX_IMAGES_PER_COLLECTION) {
        throw new Error('La colección alcanzaría el límite de imágenes.')
      }
      const destination = join(this.mediaPath, collection.id)
      await mkdir(destination, { recursive: true })
      const copiedPaths: string[] = []
      try {
        for (const sourcePath of sourcePaths) {
          if (typeof sourcePath !== 'string') throw new Error('La ruta de imagen no es válida.')
          const extension = extname(sourcePath).toLowerCase()
          if (!Object.hasOwn(IMAGE_TYPES, extension)) {
            throw new Error('Solo se admiten JPG, JPEG, PNG, WebP, GIF y AVIF.')
          }
          const sourceStat = await lstat(sourcePath)
          if (!sourceStat.isFile() || sourceStat.size === 0 || sourceStat.size > MAX_IMAGE_SIZE) {
            throw new Error('Cada imagen debe ser un archivo válido de hasta 25 MB.')
          }
          const id = randomUUID()
          const destinationPath = join(destination, `${id}${extension}`)
          await copyFile(sourcePath, destinationPath)
          copiedPaths.push(destinationPath)
          collection.images.push({ id, name: basename(sourcePath), extension })
        }
      } catch (error) {
        await Promise.all(copiedPaths.map((filePath) => rm(filePath, { force: true })))
        throw error
      }
    }).then(() => this.getState())
  }

  async removeImage(collectionId: string, imageId: string): Promise<HomePresentationState> {
    return this.mutate(async (state) => {
      const collection = this.findCollection(state, collectionId)
      const image = collection.images.find((item) => item.id === imageId)
      if (!image) throw new Error('La imagen ya no existe en la colección.')
      await rm(join(this.mediaPath, collection.id, `${image.id}${image.extension}`), {
        force: true
      })
      collection.images = collection.images.filter((item) => item.id !== imageId)
    }).then(() => this.getState())
  }

  async reorderImages(collectionId: string, imageIds: string[]): Promise<HomePresentationState> {
    if (!Array.isArray(imageIds) || imageIds.some((id) => typeof id !== 'string')) {
      throw new Error('El orden de imágenes no es válido.')
    }
    return this.mutate((state) => {
      const collection = this.findCollection(state, collectionId)
      if (
        imageIds.length !== collection.images.length ||
        new Set(imageIds).size !== imageIds.length
      ) {
        throw new Error('El orden de imágenes no coincide con la colección.')
      }
      const images = new Map(collection.images.map((image) => [image.id, image]))
      const ordered = imageIds.map((id) => {
        const image = images.get(id)
        if (!image) throw new Error('El orden incluye una imagen que no pertenece a la colección.')
        return image
      })
      collection.images = ordered
    }).then(() => this.getState())
  }

  async getImage(
    source: unknown,
    imageId: unknown,
    collectionId?: unknown,
    thumbnail = false
  ): Promise<HomePresentationImageData> {
    if (
      (source !== 'folder' && source !== 'collection') ||
      typeof imageId !== 'string' ||
      imageId.length > 260 ||
      typeof thumbnail !== 'boolean'
    ) {
      throw new Error('La imagen solicitada no es válida.')
    }
    await this.writeQueue
    const state = await this.readStoredState()
    let filePath: string
    let extension: string
    if (source === 'folder') {
      if (!state.folderPath || basename(imageId) !== imageId) {
        throw new Error('La imagen solicitada no pertenece a la carpeta seleccionada.')
      }
      extension = extname(imageId).toLowerCase()
      if (!Object.hasOwn(IMAGE_TYPES, extension)) {
        throw new Error('El formato de imagen solicitado no está permitido.')
      }
      filePath = join(state.folderPath, imageId)
      const fileStat = await lstat(filePath)
      if (!fileStat.isFile() || fileStat.size === 0 || fileStat.size > MAX_IMAGE_SIZE) {
        throw new Error('El archivo de imagen no es válido o supera 25 MB.')
      }
    } else {
      if (typeof collectionId !== 'string') throw new Error('La colección solicitada no es válida.')
      const collection = this.findCollection(state, collectionId)
      const image = collection.images.find((item) => item.id === imageId)
      if (!image) throw new Error('La imagen solicitada no pertenece a la colección.')
      extension = image.extension
      filePath = join(this.mediaPath, collection.id, `${image.id}${extension}`)
      const fileStat = await lstat(filePath)
      if (!fileStat.isFile() || fileStat.size === 0 || fileStat.size > MAX_IMAGE_SIZE) {
        throw new Error('El archivo guardado no es válido o supera 25 MB.')
      }
    }

    if (thumbnail) {
      const image = nativeImage.createFromPath(filePath)
      if (!image.isEmpty()) {
        return {
          mimeType: 'image/png',
          bytes: new Uint8Array(image.resize({ width: 280, height: 160, quality: 'good' }).toPNG())
        }
      }
    }
    return {
      mimeType: IMAGE_TYPES[extension],
      bytes: new Uint8Array(await readFile(filePath))
    }
  }

  async addWallpapers(sourcePaths: unknown): Promise<HomePresentationState> {
    if (
      !Array.isArray(sourcePaths) ||
      sourcePaths.length < 1 ||
      sourcePaths.length > 100 ||
      sourcePaths.some((path) => typeof path !== 'string')
    ) {
      throw new Error('Selecciona entre 1 y 100 archivos de imagen o video.')
    }
    return this.mutate(async (state) => {
      if (state.wallpapers.length + sourcePaths.length > 200) {
        throw new Error('La biblioteca admite hasta 200 fondos.')
      }
      await mkdir(this.wallpaperPath, { recursive: true })
      const copiedPaths: string[] = []
      const created: HomeDynamicWallpaper[] = []
      try {
        for (const sourcePath of sourcePaths as string[]) {
          const extension = extname(sourcePath).toLowerCase()
          const isImage = Object.hasOwn(DYNAMIC_IMAGE_TYPES, extension)
          const isVideo = Object.hasOwn(DYNAMIC_VIDEO_TYPES, extension)
          if (!isImage && !isVideo) {
            throw new Error(
              'Formato no admitido. Usa JPG, PNG, WebP, AVIF, GIF, MP4, WebM, OGV, M4V o MOV.'
            )
          }
          const fileStat = await lstat(sourcePath)
          const maxSize = isImage ? MAX_IMAGE_SIZE : MAX_VIDEO_SIZE
          if (!fileStat.isFile() || fileStat.size === 0 || fileStat.size > maxSize) {
            throw new Error(
              isImage
                ? 'Cada imagen debe ser un archivo válido de hasta 25 MB.'
                : 'Cada video debe ser un archivo válido de hasta 1 GB.'
            )
          }
          const id = randomUUID()
          const assetId = `${id}${extension}`
          const destinationPath = join(this.wallpaperPath, assetId)
          await copyFile(sourcePath, destinationPath)
          copiedPaths.push(destinationPath)
          created.push({
            id,
            kind: isImage ? 'image' : 'video',
            name: basename(sourcePath, extension),
            description: '',
            assetId,
            url: null,
            settings: { ...DEFAULT_WALLPAPER_SETTINGS }
          })
        }
      } catch (error) {
        await Promise.all(copiedPaths.map((filePath) => rm(filePath, { force: true })))
        throw error
      }
      state.wallpapers.unshift(...created)
      state.activeWallpaperId = created[0]?.id ?? state.activeWallpaperId
      state.settings.source = 'none'
    }).then(() => this.getState())
  }

  async addRemoteWallpaper(rawUrl: unknown, rawName: unknown): Promise<HomePresentationState> {
    if (
      typeof rawUrl !== 'string' ||
      rawUrl.length > 2048 ||
      typeof rawName !== 'string' ||
      rawName.trim().length > 100
    ) {
      throw new Error('La URL o el nombre del fondo no son válidos.')
    }
    let url: URL
    try {
      url = new URL(rawUrl.trim())
    } catch {
      throw new Error('Escribe una URL válida.')
    }
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
      throw new Error('Solo se admiten URLs HTTP o HTTPS sin credenciales.')
    }
    const host = url.hostname.toLowerCase().replace(/^www\./, '')
    const isYoutubeHost = host === 'youtu.be' || host === 'youtube.com' || host === 'm.youtube.com'
    const youtubeId = this.getYoutubeId(url)
    if (isYoutubeHost && !youtubeId) {
      throw new Error('El enlace de YouTube no contiene un identificador de video válido.')
    }
    const kind = youtubeId ? 'youtube' : 'web'
    const safeUrl = youtubeId ? `https://www.youtube.com/watch?v=${youtubeId}` : url.toString()
    const name = rawName.trim() || (youtubeId ? 'Video de YouTube' : url.hostname)
    if (url.toString().length > 2048) throw new Error('La URL supera el tamaño permitido.')
    if (url.toString().length > 2048) throw new Error('La URL supera el tamaño permitido.')
    return this.mutate((state) => {
      if (state.wallpapers.length >= 200) throw new Error('La biblioteca admite hasta 200 fondos.')
      const wallpaper: HomeDynamicWallpaper = {
        id: randomUUID(),
        kind,
        name,
        description: '',
        assetId: null,
        url: safeUrl,
        settings: {
          ...DEFAULT_WALLPAPER_SETTINGS,
          muted: true,
          volume: 50,
          interactive: false
        }
      }
      state.wallpapers.unshift(wallpaper)
      state.activeWallpaperId = wallpaper.id
      state.settings.source = 'none'
    }).then(() => this.getState())
  }

  async addPresentationWallpaper(
    source: 'folder' | 'collection',
    collectionId?: string
  ): Promise<HomePresentationState> {
    return this.mutate((state) => {
      if (source === 'folder' && !state.folderPath) {
        throw new Error('Selecciona primero una carpeta de imágenes.')
      }
      const collection =
        source === 'collection'
          ? state.collections.find((item) => item.id === collectionId)
          : undefined
      if (source === 'collection' && !collection) {
        throw new Error('Selecciona una colección de imágenes válida.')
      }
      if (state.wallpapers.length >= 200) throw new Error('La biblioteca admite hasta 200 fondos.')
      const wallpaper: HomeDynamicWallpaper = {
        id: randomUUID(),
        kind: 'presentation',
        name: collection?.name ?? basename(state.folderPath ?? 'Presentación'),
        description: collection?.description ?? '',
        assetId: null,
        url: null,
        presentationSource: source,
        ...(collection ? { presentationCollectionId: collection.id } : {}),
        settings: {
          ...DEFAULT_WALLPAPER_SETTINGS,
          intervalSeconds: state.settings.intervalSeconds,
          order: state.settings.order,
          transition: state.settings.transition,
          fit: state.settings.fit,
          dim: state.settings.dim,
          autoplay: state.settings.autoplay
        }
      }
      state.wallpapers.unshift(wallpaper)
      state.activeWallpaperId = wallpaper.id
      state.settings.source = 'none'
    }).then(() => this.getState())
  }

  async setActiveWallpaper(id: unknown): Promise<HomePresentationState> {
    if (id !== null && (typeof id !== 'string' || !/^[\da-f-]{36}$/i.test(id))) {
      throw new Error('El fondo seleccionado no es válido.')
    }
    return this.mutate((state) => {
      if (id !== null && !state.wallpapers.some((wallpaper) => wallpaper.id === id)) {
        throw new Error('El fondo seleccionado ya no existe.')
      }
      state.activeWallpaperId = id
      if (id !== null) state.settings.source = 'none'
    }).then(() => this.getState())
  }

  async updateWallpaper(id: unknown, updates: unknown): Promise<HomePresentationState> {
    if (typeof id !== 'string' || !isRecord(updates)) {
      throw new Error('Los cambios del fondo no son válidos.')
    }
    return this.mutate((state) => {
      const wallpaper = state.wallpapers.find((item) => item.id === id)
      if (!wallpaper) throw new Error('El fondo solicitado ya no existe.')
      if ('name' in updates) {
        if (typeof updates.name !== 'string' || !updates.name.trim() || updates.name.length > 100) {
          throw new Error('El nombre del fondo debe tener entre 1 y 100 caracteres.')
        }
        wallpaper.name = updates.name.trim()
      }
      if ('description' in updates) {
        if (typeof updates.description !== 'string' || updates.description.length > 500) {
          throw new Error('La descripción del fondo no puede superar 500 caracteres.')
        }
        wallpaper.description = updates.description.trim()
      }
      if ('settings' in updates) {
        wallpaper.settings = validateWallpaperSettings(updates.settings)
      }
    }).then(() => this.getState())
  }

  async removeWallpaper(id: unknown): Promise<HomePresentationState> {
    if (typeof id !== 'string' || !/^[\da-f-]{36}$/i.test(id)) {
      throw new Error('El fondo solicitado no es válido.')
    }
    return this.mutate(async (state) => {
      const wallpaper = state.wallpapers.find((item) => item.id === id)
      if (!wallpaper) throw new Error('El fondo solicitado ya no existe.')
      if (wallpaper.assetId) {
        await rm(join(this.wallpaperPath, wallpaper.assetId), { force: true })
      }
      state.wallpapers = state.wallpapers.filter((item) => item.id !== id)
      if (state.activeWallpaperId === id) state.activeWallpaperId = null
    }).then(() => this.getState())
  }

  async getWallpaperAsset(id: unknown, thumbnail = false): Promise<HomePresentationImageData> {
    const wallpaper = await this.findWallpaper(id, 'image')
    if (!wallpaper.assetId) throw new Error('El fondo no contiene una imagen local.')
    const extension = extname(wallpaper.assetId).toLowerCase()
    const filePath = join(this.wallpaperPath, wallpaper.assetId)
    const fileStat = await lstat(filePath)
    if (!fileStat.isFile() || fileStat.size === 0 || fileStat.size > MAX_IMAGE_SIZE) {
      throw new Error('El archivo de imagen guardado no es válido.')
    }
    const image = nativeImage.createFromPath(filePath)
    if (image.isEmpty()) throw new Error('No se pudo interpretar el archivo de imagen.')
    if (thumbnail) {
      return {
        mimeType: 'image/png',
        bytes: new Uint8Array(image.resize({ width: 280, height: 160, quality: 'good' }).toPNG())
      }
    }
    return {
      mimeType: DYNAMIC_IMAGE_TYPES[extension],
      bytes: new Uint8Array(await readFile(filePath))
    }
  }

  async getWallpaperAssetPath(id: unknown): Promise<{ path: string; mimeType: string }> {
    const wallpaper = await this.findWallpaper(id, 'video')
    if (!wallpaper.assetId) throw new Error('El fondo no contiene un video local.')
    const extension = extname(wallpaper.assetId).toLowerCase()
    const filePath = join(this.wallpaperPath, wallpaper.assetId)
    const fileStat = await lstat(filePath)
    if (!fileStat.isFile() || fileStat.size === 0 || fileStat.size > MAX_VIDEO_SIZE) {
      throw new Error('El archivo de video guardado no es válido.')
    }
    return { path: filePath, mimeType: DYNAMIC_VIDEO_TYPES[extension] }
  }

  private async findWallpaper(id: unknown, kind: 'image' | 'video'): Promise<HomeDynamicWallpaper> {
    if (typeof id !== 'string' || !/^[\da-f-]{36}$/i.test(id)) {
      throw new Error('El identificador del fondo no es válido.')
    }
    await this.writeQueue
    const state = await this.readStoredState()
    const wallpaper = state.wallpapers.find((item) => item.id === id && item.kind === kind)
    if (!wallpaper) throw new Error('El fondo solicitado no está disponible.')
    return wallpaper
  }

  private getYoutubeId(url: URL): string | null {
    const host = url.hostname.toLowerCase().replace(/^www\./, '')
    let candidate = ''
    if (host === 'youtu.be') {
      candidate = url.pathname.split('/').filter(Boolean)[0] ?? ''
    } else if (host === 'youtube.com' || host === 'm.youtube.com') {
      const segments = url.pathname.split('/').filter(Boolean)
      if (url.pathname === '/watch') candidate = url.searchParams.get('v') ?? ''
      else if (['shorts', 'embed', 'live'].includes(segments[0] ?? '')) {
        candidate = segments[1] ?? ''
      }
    }
    return /^[\w-]{11}$/.test(candidate) ? candidate : null
  }

  private findCollection(state: StoredState, id: string): StoredCollection {
    if (typeof id !== 'string' || !/^[\da-f-]{36}$/i.test(id)) {
      throw new Error('El identificador de colección no es válido.')
    }
    const collection = state.collections.find((item) => item.id === id)
    if (!collection) throw new Error('La colección solicitada ya no existe.')
    return collection
  }
}
