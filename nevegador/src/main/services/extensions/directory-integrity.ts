import { createHash } from 'crypto'
import { createReadStream, lstatSync, readdirSync } from 'fs'
import { join, relative, resolve } from 'path'

const maximumFiles = 10_000
const maximumTreeBytes = 500 * 1024 * 1024

export async function getDirectoryIntegrityHash(directory: string): Promise<string> {
  const root = resolve(directory)
  const rootInfo = lstatSync(root)
  if (!rootInfo.isDirectory() || rootInfo.isSymbolicLink()) {
    throw new Error('La carpeta de la extensión no es un directorio seguro.')
  }
  const treeHash = createHash('sha256')
  let fileCount = 0
  let totalBytes = 0

  const appendPath = (kind: 'D' | 'F', path: string): void => {
    const pathBuffer = Buffer.from(path.replace(/\\/g, '/'), 'utf8')
    const length = Buffer.alloc(4)
    length.writeUInt32LE(pathBuffer.length)
    treeHash.update(kind)
    treeHash.update(length)
    treeHash.update(pathBuffer)
  }

  const walk = async (directoryPath: string): Promise<void> => {
    const entries = readdirSync(directoryPath).sort((left, right) => left.localeCompare(right))
    for (const name of entries) {
      fileCount += 1
      if (fileCount > maximumFiles) throw new Error('La extensión contiene demasiados archivos.')
      const path = join(directoryPath, name)
      const info = lstatSync(path)
      if (info.isSymbolicLink()) throw new Error('No se permiten enlaces simbólicos en una extensión.')
      const relativePath = relative(root, path)
      if (info.isDirectory()) {
        appendPath('D', relativePath)
        await walk(path)
      } else if (info.isFile()) {
        totalBytes += info.size
        if (totalBytes > maximumTreeBytes) {
          throw new Error('La extensión supera el tamaño máximo permitido.')
        }
        appendPath('F', relativePath)
        const fileHash = createHash('sha256')
        for await (const chunk of createReadStream(path)) fileHash.update(chunk)
        treeHash.update(fileHash.digest())
      } else {
        throw new Error('La extensión contiene un tipo de archivo no compatible.')
      }
    }
  }

  await walk(root)
  return treeHash.digest('hex')
}
