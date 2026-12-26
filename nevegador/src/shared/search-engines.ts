import type { BrowserSearchEngine, BrowserSearchSettings } from '../preload/types'

export const DEFAULT_SEARCH_ENGINE_ID = 'google'

export const BUILTIN_SEARCH_ENGINES: readonly BrowserSearchEngine[] = [
  {
    id: 'google',
    name: 'Google',
    keyword: 'google.com',
    searchUrl: 'https://www.google.com/search?q={searchTerms}',
    isDefault: false
  },
  {
    id: 'bing',
    name: 'Microsoft Bing',
    keyword: 'bing.com',
    searchUrl: 'https://www.bing.com/search?q={searchTerms}',
    isDefault: false
  },
  {
    id: 'duckduckgo',
    name: 'DuckDuckGo',
    keyword: 'duckduckgo.com',
    searchUrl: 'https://duckduckgo.com/?q={searchTerms}',
    isDefault: false
  },
  {
    id: 'brave',
    name: 'Brave Search',
    keyword: 'search.brave.com',
    searchUrl: 'https://search.brave.com/search?q={searchTerms}',
    isDefault: false
  },
  {
    id: 'yahoo',
    name: 'Yahoo Search',
    keyword: 'search.yahoo.com',
    searchUrl: 'https://search.yahoo.com/search?p={searchTerms}',
    isDefault: false
  },
  {
    id: 'ecosia',
    name: 'Ecosia',
    keyword: 'ecosia.org',
    searchUrl: 'https://www.ecosia.org/search?q={searchTerms}',
    isDefault: false
  },
  {
    id: 'startpage',
    name: 'Startpage',
    keyword: 'startpage.com',
    searchUrl: 'https://www.startpage.com/sp/search?query={searchTerms}',
    isDefault: false
  },
  {
    id: 'yandex',
    name: 'Yandex',
    keyword: 'yandex.com',
    searchUrl: 'https://yandex.com/search/?text={searchTerms}',
    isDefault: false
  }
]

export function normalizeSearchTemplate(searchUrl: string): string {
  return searchUrl.replace(/%s/g, '{searchTerms}')
}

export function mergeSearchEngines(
  existingEngines: readonly BrowserSearchEngine[]
): BrowserSearchEngine[] {
  const engines = new Map<string, BrowserSearchEngine>()
  for (const engine of BUILTIN_SEARCH_ENGINES) {
    engines.set(normalizeSearchTemplate(engine.searchUrl), { ...engine })
  }
  for (const engine of existingEngines) {
    const searchUrl = normalizeSearchTemplate(engine.searchUrl)
    if (!engines.has(searchUrl)) engines.set(searchUrl, { ...engine, searchUrl })
  }
  return [...engines.values()].map((engine) => ({ ...engine, isDefault: false }))
}

export function resolveSearchEngineId(
  engines: readonly BrowserSearchEngine[],
  selectedId: string | null | undefined
): string {
  const selected = engines.find((engine) => engine.id === selectedId)
  if (!selected) return DEFAULT_SEARCH_ENGINE_ID

  const template = normalizeSearchTemplate(selected.searchUrl)
  return (
    BUILTIN_SEARCH_ENGINES.find((engine) => normalizeSearchTemplate(engine.searchUrl) === template)
      ?.id ?? selected.id
  )
}

export function getSearchSettings(
  engines: readonly BrowserSearchEngine[],
  defaultSearchEngineId: string | null
): BrowserSearchSettings {
  const selectedId = resolveSearchEngineId(engines, defaultSearchEngineId)
  return {
    searchEngines: engines.map((engine) => ({
      ...engine,
      isDefault: engine.id === selectedId
    })),
    defaultSearchEngineId: selectedId
  }
}

export function buildSearchUrl(searchUrl: string, query: string): string {
  return normalizeSearchTemplate(searchUrl).replace(/\{searchTerms\}/g, encodeURIComponent(query))
}
