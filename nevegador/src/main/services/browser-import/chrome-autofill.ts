import type { BrowserAutofillEntry } from '../../../preload/types'
import { getTableColumns, withReadOnlyChromeDatabase } from './chrome-sqlite'

export function readChromeAutofill(profilePath: string): BrowserAutofillEntry[] {
  return withReadOnlyChromeDatabase(profilePath, 'Web Data', (database) => {
    const columns = getTableColumns(database, 'autofill')
    if (!columns.has('name') || !columns.has('value')) {
      throw new Error('Este perfil no contiene registros de autocompletado compatibles.')
    }

    const useCountExpression = columns.has('count') ? 'count' : '0'
    const lastUsedExpression = columns.has('date_last_used')
      ? 'CAST((date_last_used - 11644473600000000) / 1000 AS INTEGER)'
      : 'NULL'
    const rows = database
      .prepare(`
        SELECT name, value, ${useCountExpression} AS useCount, ${lastUsedExpression} AS lastUsed
        FROM autofill
        WHERE value IS NOT NULL AND value != ''
        ORDER BY ${columns.has('date_last_used') ? 'date_last_used DESC' : 'name COLLATE NOCASE'}
        LIMIT 5000
      `)
      .all()
    const entries = new Map<string, BrowserAutofillEntry>()
    for (const row of rows) {
      if (typeof row.name !== 'string' || typeof row.value !== 'string') continue
      const name = row.name.trim()
      const value = row.value.trim()
      if (!name || !value) continue
      const key = `${name.toLowerCase()}\u0000${value}`
      if (entries.has(key)) continue
      const useCount = typeof row.useCount === 'number' ? row.useCount : 0
      const lastUsed = typeof row.lastUsed === 'number' ? row.lastUsed : undefined
      entries.set(key, {
        name,
        value,
        useCount,
        ...(lastUsed !== undefined ? { lastUsed } : {})
      })
    }
    return [...entries.values()]
  })
}
