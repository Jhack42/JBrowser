import type { HomeBackgroundMedia } from './background-types'

const DATABASE_NAME = 'navegador-home'
const DATABASE_VERSION = 1
const STORE_NAME = 'background-media'

function openDatabase(): Promise<IDBDatabase> {
  if (!('indexedDB' in window)) {
    return Promise.reject(new Error('Este perfil no permite guardar fondos locales.'))
  }

  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION)
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) {
        request.result.createObjectStore(STORE_NAME, { keyPath: 'id' })
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () =>
      reject(request.error ?? new Error('No se pudo abrir el almacenamiento de fondos.'))
    request.onblocked = () => reject(new Error('El almacenamiento de fondos está ocupado.'))
  })
}

export async function getBackgroundMedia(): Promise<unknown[]> {
  const database = await openDatabase()

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, 'readonly')
    const request = transaction.objectStore(STORE_NAME).getAll()
    let media: unknown[] = []

    request.onsuccess = () => {
      media = request.result as unknown[]
    }
    request.onerror = () =>
      reject(request.error ?? new Error('No se pudieron leer los fondos guardados.'))
    transaction.oncomplete = () => {
      database.close()
      resolve(media)
    }
    transaction.onerror = () => {
      database.close()
      reject(transaction.error ?? new Error('Falló la lectura de los fondos guardados.'))
    }
    transaction.onabort = () => {
      database.close()
      reject(transaction.error ?? new Error('Se canceló la lectura de los fondos guardados.'))
    }
  })
}

export async function saveBackgroundMedia(media: HomeBackgroundMedia): Promise<void> {
  const database = await openDatabase()

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, 'readwrite')
    transaction.objectStore(STORE_NAME).put(media)
    transaction.oncomplete = () => {
      database.close()
      resolve()
    }
    transaction.onerror = () => {
      database.close()
      reject(transaction.error ?? new Error('No se pudo guardar el fondo local.'))
    }
    transaction.onabort = () => {
      database.close()
      reject(transaction.error ?? new Error('Se canceló el guardado del fondo local.'))
    }
  })
}

export async function deleteBackgroundMedia(id: string): Promise<void> {
  const database = await openDatabase()

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, 'readwrite')
    transaction.objectStore(STORE_NAME).delete(id)
    transaction.oncomplete = () => {
      database.close()
      resolve()
    }
    transaction.onerror = () => {
      database.close()
      reject(transaction.error ?? new Error('No se pudo quitar el fondo local.'))
    }
    transaction.onabort = () => {
      database.close()
      reject(transaction.error ?? new Error('Se canceló la eliminación del fondo local.'))
    }
  })
}
