import { copyFileSync, createWriteStream, lstatSync, mkdirSync, readdirSync } from 'fs'
import { basename, isAbsolute, join, relative, resolve, sep } from 'path'
import { pipeline } from 'stream/promises'
import * as yauzl from 'yauzl'

const maximumEntries = 10_000
const maximumFileBytes = 100 * 1024 * 1024
const maximumExpandedBytes = 500 * 1024 * 1024
const maximumDirectoryDepth = 64

interface CopyLimits {
  entryCount: number
  totalBytes: number
}

function isWithinDirectory(root: string, target: string): boolean {
  const pathFromRoot = relative(root, target)
  return pathFromRoot !== '' && pathFromRoot !== '..' && !pathFromRoot.startsWith(`..${sep}`) && !isAbsolute(pathFromRoot)
}

function getSafeEntryPath(root: string, fileName: string): string {
  if (!fileName || fileName.includes('\\') || fileName.includes('\0')) {
    throw new Error('El paquete contiene una ruta de archivo no válida.')
  }
  const validationError = yauzl.validateFileName(fileName)
  if (validationError) throw new Error(`El paquete contiene una ruta no segura: ${validationError}`)

  const segments = fileName.split('/')
  if (segments[segments.length - 1] === '') segments.pop()
  if (
    !segments.length ||
    segments.some(
      (segment) =>
        !segment ||
        segment === '.' ||
        segment === '..' ||
        segment.includes(':') ||
        /[. ]$/.test(segment) ||
        /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(segment)
    )
  ) {
    throw new Error('El paquete contiene una ruta de archivo no segura.')
  }

  const target = resolve(root, ...segments)
  if (!isWithinDirectory(root, target)) {
    throw new Error('El paquete intenta escribir fuera de su directorio.')
  }
  return target
}

function openZip(buffer: Buffer): Promise<yauzl.ZipFile> {
  return new Promise((resolveZip, reject) => {
    yauzl.fromBuffer(
      buffer,
      {
        autoClose: true,
        decodeStrings: true,
        lazyEntries: true,
        strictFileNames: true,
        validateEntrySizes: true
      },
      (error, zipFile) => {
        if (error) reject(error)
        else if (!zipFile) reject(new Error('No se pudo abrir el archivo ZIP de la extensión.'))
        else resolveZip(zipFile)
      }
    )
  })
}

export async function extractExtensionArchive(archive: Buffer, destination: string): Promise<void> {
  const root = resolve(destination)
  mkdirSync(root, { recursive: true, mode: 0o700 })
  const zipFile = await openZip(archive)
  if (zipFile.entryCount > maximumEntries) {
    zipFile.close()
    throw new Error('El paquete contiene demasiados archivos.')
  }

  await new Promise<void>((resolveExtraction, rejectExtraction) => {
    let finished = false
    let entryCount = 0
    let totalBytes = 0
    const seenPaths = new Set<string>()
    const fail = (error: Error): void => {
      if (finished) return
      finished = true
      zipFile.close()
      rejectExtraction(error)
    }

    zipFile.on('error', fail)
    zipFile.on('end', () => {
      if (finished) return
      finished = true
      resolveExtraction()
    })
    zipFile.on('entry', (entry: yauzl.Entry) => {
      void (async () => {
        entryCount += 1
        if (entryCount > maximumEntries) throw new Error('El paquete contiene demasiados archivos.')
        if (entry.isEncrypted()) throw new Error('El paquete contiene archivos cifrados no compatibles.')
        if (entry.compressionMethod !== 0 && entry.compressionMethod !== 8) {
          throw new Error('El paquete usa un método de compresión no compatible.')
        }
        if (
          !Number.isSafeInteger(entry.uncompressedSize) ||
          entry.uncompressedSize < 0 ||
          entry.uncompressedSize > maximumFileBytes
        ) {
          throw new Error('Un archivo de la extensión supera el tamaño permitido.')
        }
        totalBytes += entry.uncompressedSize
        if (totalBytes > maximumExpandedBytes) {
          throw new Error('El contenido extraído supera el tamaño máximo permitido.')
        }

        const unixMode = (entry.externalFileAttributes >>> 16) & 0xffff
        const unixFileType = unixMode & 0xf000
        if (unixFileType === 0xa000 || (unixFileType !== 0 && unixFileType !== 0x8000 && unixFileType !== 0x4000)) {
          throw new Error('No se permiten enlaces simbólicos ni archivos especiales en una extensión.')
        }

        const target = getSafeEntryPath(root, entry.fileName)
        const collisionKey = relative(root, target).toLocaleLowerCase('en-US')
        if (seenPaths.has(collisionKey)) throw new Error('El paquete contiene rutas duplicadas.')
        seenPaths.add(collisionKey)

        if (entry.fileName.endsWith('/') || unixFileType === 0x4000) {
          mkdirSync(target, { recursive: true, mode: 0o700 })
        } else {
          mkdirSync(resolve(target, '..'), { recursive: true, mode: 0o700 })
          await new Promise<void>((resolveRead, rejectRead) => {
            zipFile.openReadStream(entry, (error, input) => {
              if (error) {
                rejectRead(error)
                return
              }
              if (!input) {
                rejectRead(new Error('No se pudo leer un archivo del paquete.'))
                return
              }
              void pipeline(input, createWriteStream(target, { flags: 'wx', mode: 0o600 }))
                .then(resolveRead)
                .catch(rejectRead)
            })
          })
        }
        zipFile.readEntry()
      })().catch((error: unknown) =>
        fail(error instanceof Error ? error : new Error('No se pudo extraer el paquete de extensión.'))
      )
    })

    zipFile.readEntry()
  })
}

export function copyUnpackedExtension(source: string, destination: string): void {
  const root = resolve(source)
  const targetRoot = resolve(destination)
  const limits: CopyLimits = { entryCount: 0, totalBytes: 0 }

  const copyDirectory = (currentSource: string, currentTarget: string, depth: number): void => {
    if (depth > maximumDirectoryDepth) throw new Error('La carpeta tiene demasiados niveles.')
    const sourceInfo = lstatSync(currentSource)
    if (!sourceInfo.isDirectory() || sourceInfo.isSymbolicLink()) {
      throw new Error('La carpeta seleccionada no es un directorio seguro.')
    }
    mkdirSync(currentTarget, { recursive: true, mode: 0o700 })
    for (const entry of readdirSync(currentSource, { withFileTypes: true })) {
      limits.entryCount += 1
      if (limits.entryCount > maximumEntries) throw new Error('La carpeta contiene demasiados archivos.')
      const sourcePath = join(currentSource, entry.name)
      const targetPath = join(currentTarget, entry.name)
      const info = lstatSync(sourcePath)
      if (info.isSymbolicLink()) {
        throw new Error('No se permiten enlaces simbólicos dentro de una extensión.')
      }
      if (info.isDirectory()) {
        copyDirectory(sourcePath, targetPath, depth + 1)
      } else if (info.isFile()) {
        if (info.size > maximumFileBytes) {
          throw new Error(`El archivo "${basename(sourcePath)}" supera el tamaño permitido.`)
        }
        limits.totalBytes += info.size
        if (limits.totalBytes > maximumExpandedBytes) {
          throw new Error('La carpeta supera el tamaño máximo permitido.')
        }
        copyFileSync(sourcePath, targetPath)
      } else {
        throw new Error('La carpeta contiene un tipo de archivo no compatible.')
      }
    }
  }

  copyDirectory(root, targetRoot, 0)
}
