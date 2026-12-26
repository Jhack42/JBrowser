import type {
  BrowserImportCategory,
  BrowserImportCategoryPreview,
  BrowserImportPreview,
  BrowserImportProgress,
  BrowserImportRequest,
  BrowserImportResult,
  BrowserProfile,
  BrowserSourceId
} from '../../../preload/types'
import { getBrowserInstallation } from './browser-detector'
import { readChromeAutofill } from './chrome-autofill'
import { readChromeBookmarks } from './chrome-bookmarks'
import { chromeHistoryLimit, readChromeHistory } from './chrome-history'
import { getChromePasswordImportAvailability } from './chrome-passwords'
import { readChromeSearchEngines } from './chrome-search-engines'
import { readChromeCompatibleSettings } from './chrome-settings'
import { getBrowserProfile, resolveProfilePath } from './profile-detector'

const categoryIds: BrowserImportCategory[] = [
  'bookmarks',
  'history',
  'search-engines',
  'settings',
  'autofill',
  'passwords',
  'open-tabs'
]
const categoryNames: Record<BrowserImportCategory, string> = {
  bookmarks: 'marcadores',
  history: 'historial',
  'search-engines': 'motores de búsqueda',
  settings: 'configuración',
  autofill: 'autocompletado',
  passwords: 'contraseñas',
  'open-tabs': 'pestañas abiertas'
}

interface ImportTarget {
  browserId: BrowserSourceId
  browserName: string
  profile: BrowserProfile
  profilePath: string
}

interface ImportOptions {
  autofillAvailable?: boolean
}

function resolveImportTarget(browserId: BrowserSourceId, profileId: string): ImportTarget {
  const installation = getBrowserInstallation(browserId)
  if (!installation) throw new Error('El navegador seleccionado ya no está disponible.')
  const profile = getBrowserProfile(installation, profileId)
  if (!profile) throw new Error('El perfil seleccionado ya no está disponible.')
  return {
    browserId,
    browserName: installation.name,
    profile,
    profilePath: resolveProfilePath(installation, profileId)
  }
}

function validateRequest(request: BrowserImportRequest): void {
  if (
    !request ||
    !['chrome-stable', 'chrome-beta', 'chrome-dev', 'chromium'].includes(request.browserId)
  ) {
    throw new Error('El navegador solicitado no es compatible.')
  }
  if (typeof request.profileId !== 'string' || request.profileId.length > 64) {
    throw new Error('El perfil solicitado no es válido.')
  }
  if (!Array.isArray(request.categories) || request.categories.length === 0) {
    throw new Error('Selecciona al menos una categoría para importar.')
  }
  if (request.categories.some((category) => !categoryIds.includes(category))) {
    throw new Error('La solicitud contiene una categoría no compatible.')
  }
}

function readCategory(
  category: BrowserImportCategory,
  target: ImportTarget,
  options: ImportOptions
): BrowserImportCategoryPreview {
  if (category === 'bookmarks') {
    const bookmarks = readChromeBookmarks(target.profilePath)
    return {
      category,
      count: bookmarks.length,
      available: true,
      message: 'Marcadores y carpetas que se pueden importar.',
      examples: bookmarks.slice(0, 3).map((bookmark) => bookmark.title)
    }
  }
  if (category === 'history') {
    const history = readChromeHistory(target.profilePath)
    return {
      category,
      count: history.length,
      available: true,
      message:
        history.length === chromeHistoryLimit
          ? `Se mostrarán como máximo los ${chromeHistoryLimit} registros más recientes.`
          : 'Historial HTTP/HTTPS disponible para importar.',
      examples: history.slice(0, 3).map((item) => item.title)
    }
  }
  if (category === 'search-engines') {
    const engines = readChromeSearchEngines(
      target.profilePath,
      `${target.browserId}:${target.profile.id}`
    )
    return {
      category,
      count: engines.length,
      available: true,
      message: 'Motores de búsqueda con una URL de búsqueda compatible.',
      examples: engines.slice(0, 3).map((engine) => engine.name)
    }
  }
  if (category === 'settings') {
    const settings = readChromeCompatibleSettings(target.profilePath)
    return {
      category,
      count: settings.homeUrl || settings.homeUrlIsNewTab ? 1 : 0,
      available: true,
      message: settings.homeUrl
        ? 'Se puede importar la página de inicio HTTP/HTTPS.'
        : settings.homeUrlIsNewTab
          ? 'Se restaurará la página de nueva pestaña como página de inicio.'
          : 'No se encontró una página de inicio compatible para importar.',
      examples: settings.homeUrl ? [settings.homeUrl] : []
    }
  }
  if (category === 'autofill') {
    if (options.autofillAvailable === false) {
      return {
        category,
        count: 0,
        available: false,
        message: 'El almacenamiento cifrado del sistema no está disponible en este equipo.',
        examples: []
      }
    }
    const entries = readChromeAutofill(target.profilePath)
    return {
      category,
      count: entries.length,
      available: true,
      message: 'Datos de autocompletado guardados localmente; no se muestran valores en la vista previa.',
      examples: [...new Set(entries.slice(0, 3).map((entry) => entry.name))]
    }
  }
  if (category === 'passwords') {
    return {
      category,
      count: 0,
      available: false,
      message: getChromePasswordImportAvailability().message,
      examples: []
    }
  }
  return {
    category,
    count: 0,
    available: false,
    message:
      'Chrome guarda las sesiones en un formato binario interno; no se importan pestañas abiertas para evitar una restauración incompleta.',
    examples: []
  }
}

function selectCategories(request: BrowserImportRequest): BrowserImportCategory[] {
  return [...new Set(request.categories)]
}

export async function previewBrowserImport(
  request: BrowserImportRequest,
  options: ImportOptions = {}
): Promise<BrowserImportPreview> {
  validateRequest(request)
  const target = resolveImportTarget(request.browserId, request.profileId)
  const warnings: string[] = []
  const categories = selectCategories(request).map((category) => {
    try {
      return readCategory(category, target, options)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'No se pudo leer esta categoría.'
      warnings.push(`${categoryNames[category]}: ${message}`)
      return { category, count: 0, available: false, message, examples: [] }
    }
  })
  return {
    browserName: target.browserName,
    profileName: target.profile.name,
    categories,
    warnings
  }
}

export async function importBrowserData(
  request: BrowserImportRequest,
  onProgress: (progress: BrowserImportProgress) => void,
  options: ImportOptions = {}
): Promise<BrowserImportResult> {
  validateRequest(request)
  const target = resolveImportTarget(request.browserId, request.profileId)
  const categories = selectCategories(request)
  const result: BrowserImportResult = {
    browserName: target.browserName,
    profileName: target.profile.name,
    importedCategories: [],
    bookmarks: [],
    history: [],
    searchEngines: [],
    autofill: [],
    autofillCount: 0,
    warnings: []
  }

  for (const [index, category] of categories.entries()) {
    onProgress({
      completed: index,
      total: categories.length,
      message: `Importando ${categoryNames[category]}…`
    })
    await new Promise<void>((resolve) => setImmediate(resolve))
    try {
      let available = true
      if (category === 'bookmarks') {
        result.bookmarks = readChromeBookmarks(target.profilePath)
      } else if (category === 'history') {
        result.history = readChromeHistory(target.profilePath)
        if (result.history.length === chromeHistoryLimit) {
          result.warnings.push(
            `El historial se limitó a los ${chromeHistoryLimit} registros más recientes.`
          )
        }
      } else if (category === 'search-engines') {
        result.searchEngines = readChromeSearchEngines(
          target.profilePath,
          `${target.browserId}:${target.profile.id}`
        )
      } else if (category === 'settings') {
        const settings = readChromeCompatibleSettings(target.profilePath)
        result.homeUrl = settings.homeUrl
        result.homeUrlIsNewTab = settings.homeUrlIsNewTab
      } else if (category === 'autofill') {
        if (options.autofillAvailable === false) {
          result.warnings.push(
            'Autocompletado: el almacenamiento cifrado del sistema no está disponible en este equipo.'
          )
          available = false
        } else {
          result.autofill = readChromeAutofill(target.profilePath)
        }
      } else {
        const status = readCategory(category, target, options)
        if (!status.available) {
          result.warnings.push(`${categoryNames[category]}: ${status.message}`)
          available = false
        }
      }
      if (available) result.importedCategories.push(category)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'No se pudo importar esta categoría.'
      result.warnings.push(`${categoryNames[category]}: ${message}`)
    }
    onProgress({
      completed: index + 1,
      total: categories.length,
      message: `Procesada categoría ${index + 1} de ${categories.length}.`
    })
  }

  if (result.importedCategories.length === 0) {
    throw new Error(result.warnings.join('\n') || 'No se encontraron datos importables.')
  }
  return result
}
