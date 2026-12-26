import type { BrowserSearchEngine } from '../../../preload/types'
import { getTableColumns, isWebUrl, withReadOnlyChromeDatabase } from './chrome-sqlite'

function getDefaultSearchProviderId(database: Parameters<typeof getTableColumns>[0]): string {
  const columns = getTableColumns(database, 'meta')
  if (!columns.has('key') || !columns.has('value')) return ''
  const row = database
    .prepare('SELECT value FROM meta WHERE key = ?')
    .get('Default Search Provider ID')
  return row && row.value !== null && row.value !== undefined ? String(row.value) : ''
}

export function readChromeSearchEngines(
  profilePath: string,
  idPrefix: string
): BrowserSearchEngine[] {
  return withReadOnlyChromeDatabase(profilePath, 'Web Data', (database) => {
    const columns = getTableColumns(database, 'keywords')
    if (!columns.has('url') || !columns.has('short_name')) {
      throw new Error('Chrome no contiene motores de búsqueda importables en este perfil.')
    }

    const idExpression = columns.has('id') ? 'id' : "''"
    const keywordExpression = columns.has('keyword') ? 'keyword' : "''"
    const defaultId = getDefaultSearchProviderId(database)
    const rows = database
      .prepare(`
        SELECT ${idExpression} AS id, short_name AS name, ${keywordExpression} AS keyword, url
        FROM keywords
        ORDER BY short_name COLLATE NOCASE
        LIMIT 500
      `)
      .all()
    const engines = new Map<string, BrowserSearchEngine>()
    for (const row of rows) {
      if (
        typeof row.name !== 'string' ||
        typeof row.url !== 'string' ||
        !row.url.includes('{searchTerms}') ||
        !isWebUrl(row.url.replace('{searchTerms}', 'search'))
      ) {
        continue
      }
      const idValue = row.id === null || row.id === undefined ? '' : String(row.id)
      const keyword = typeof row.keyword === 'string' ? row.keyword : ''
      const id = `${idPrefix}:${idValue || keyword || row.name}`
      engines.set(id, {
        id,
        name: row.name.trim() || keyword || row.url,
        keyword,
        searchUrl: row.url,
        isDefault: idValue !== '' && idValue === defaultId
      })
    }
    return [...engines.values()]
  })
}
