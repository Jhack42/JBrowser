import { existsSync, readFileSync, statSync } from 'fs'
import { join } from 'path'
import { DatabaseSync } from 'node:sqlite'

const maximumJsonFileSize = 64 * 1024 * 1024

export function readChromeJson(profilePath: string, filename: string): unknown {
  const filePath = join(profilePath, filename)
  if (!existsSync(filePath)) throw new Error(`${filename} no existe en el perfil seleccionado.`)
  if (statSync(filePath).size > maximumJsonFileSize) {
    throw new Error(`${filename} supera el tamaño máximo admitido para importar.`)
  }
  try {
    return JSON.parse(readFileSync(filePath, 'utf8'))
  } catch (error) {
    throw new Error(
      `No se pudo leer ${filename}: ${error instanceof Error ? error.message : 'archivo inválido'}`
    )
  }
}

export function withReadOnlyChromeDatabase<T>(
  profilePath: string,
  filename: string,
  operation: (database: DatabaseSync) => T
): T {
  const filePath = join(profilePath, filename)
  if (!existsSync(filePath)) throw new Error(`${filename} no existe en el perfil seleccionado.`)
  const database = new DatabaseSync(filePath, { readOnly: true, timeout: 2500 })
  try {
    return operation(database)
  } finally {
    database.close()
  }
}

export function getTableColumns(database: DatabaseSync, tableName: string): Set<string> {
  const rows = database.prepare(`PRAGMA table_info("${tableName}")`).all()
  return new Set(
    rows.flatMap((row) => (typeof row.name === 'string' ? [row.name] : []))
  )
}

export function isWebUrl(value: string): boolean {
  try {
    const protocol = new URL(value).protocol
    return protocol === 'http:' || protocol === 'https:'
  } catch {
    return false
  }
}
