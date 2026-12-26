import type { BrowserHistoryItem } from '../../../preload/types'
import { getTableColumns, isWebUrl, withReadOnlyChromeDatabase } from './chrome-sqlite'

export const chromeHistoryLimit = 20000

export function readChromeHistory(profilePath: string): BrowserHistoryItem[] {
  return withReadOnlyChromeDatabase(profilePath, 'History', (database) => {
    const columns = getTableColumns(database, 'urls')
    if (!columns.has('url')) throw new Error('El historial de Chrome no contiene la tabla esperada.')

    const titleExpression = columns.has('title') ? 'title' : "''"
    const lastVisitedExpression = columns.has('last_visit_time')
      ? 'CAST((last_visit_time - 11644473600000000) / 1000 AS INTEGER)'
      : '0'
    const query = database.prepare(`
      SELECT ${titleExpression} AS title, url, ${lastVisitedExpression} AS lastVisited
      FROM urls
      WHERE url LIKE 'http://%' OR url LIKE 'https://%'
      ORDER BY ${columns.has('last_visit_time') ? 'last_visit_time DESC' : 'url ASC'}
      LIMIT ${chromeHistoryLimit}
    `)
    const rows = query.all()
    const uniqueItems = new Map<string, BrowserHistoryItem>()
    for (const row of rows) {
      if (typeof row.url !== 'string' || !isWebUrl(row.url)) continue
      const lastVisited = typeof row.lastVisited === 'number' ? row.lastVisited : undefined
      const title = typeof row.title === 'string' && row.title.trim() ? row.title.trim() : row.url
      const current = uniqueItems.get(row.url)
      if (!current || (lastVisited ?? 0) > (current.lastVisited ?? 0)) {
        uniqueItems.set(row.url, {
          title,
          url: row.url,
          ...(lastVisited !== undefined ? { lastVisited } : {})
        })
      }
    }
    return [...uniqueItems.values()].sort(
      (left, right) => (right.lastVisited ?? 0) - (left.lastVisited ?? 0)
    )
  })
}
