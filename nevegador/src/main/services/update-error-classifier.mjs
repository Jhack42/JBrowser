/* eslint @typescript-eslint/explicit-function-return-type: off */
const UPDATE_ERROR_MESSAGES = {
  'no-releases':
    'No hay Releases públicas disponibles en Jhack42/navegador-releases. Publica una versión estable con latest.yml.',
  network: 'No se pudo conectar con GitHub. Comprueba tu conexión e inténtalo de nuevo.',
  'repository-inaccessible':
    'El repositorio de actualizaciones no existe o no es accesible públicamente.',
  'metadata-missing':
    'La Release encontrada no contiene latest.yml; la publicación está incompleta.',
  'metadata-invalid':
    'latest.yml tiene un formato inválido o no corresponde con la versión publicada.',
  'download-failed':
    'Falló la descarga de la actualización. Comprueba la conexión e inténtalo de nuevo.',
  'install-failed': 'No se pudo iniciar la instalación. La aplicación no se reinició.',
  'check-failed': 'No se pudieron comprobar las actualizaciones. Consulta los logs internos.',
  cancelled: 'Instalación cancelada. La actualización descargada sigue lista para instalar.'
}

function getErrorDetails(error) {
  const codes = []
  const statusCodes = []
  const messages = []
  const visited = new Set()
  let current = error

  for (let depth = 0; depth < 5 && current != null; depth += 1) {
    if (typeof current === 'string') {
      messages.push(current)
      break
    }
    if (typeof current !== 'object' || visited.has(current)) break
    visited.add(current)

    if (typeof current.code === 'string') codes.push(current.code)
    if (typeof current.statusCode === 'number') statusCodes.push(current.statusCode)
    if (typeof current.message === 'string') messages.push(current.message)
    current = current.cause
  }

  return { codes, statusCodes, technicalMessage: messages.join('\n') || 'Unknown updater error' }
}

export function classifyUpdateError(error, stage) {
  const details = getErrorDetails(error)
  const codes = new Set(details.codes)

  if (codes.has('ERR_UPDATER_NO_PUBLISHED_VERSIONS')) return 'no-releases'
  if (codes.has('ERR_UPDATER_CHANNEL_FILE_NOT_FOUND')) return 'metadata-missing'
  if (
    codes.has('ERR_UPDATER_INVALID_UPDATE_INFO') ||
    codes.has('ERR_UPDATER_INVALID_RELEASE_FEED') ||
    codes.has('ERR_UPDATER_INVALID_VERSION')
  ) {
    return 'metadata-invalid'
  }
  if (
    codes.has('ENOTFOUND') ||
    codes.has('EAI_AGAIN') ||
    codes.has('ECONNREFUSED') ||
    codes.has('ECONNRESET') ||
    codes.has('ETIMEDOUT') ||
    codes.has('ERR_INTERNET_DISCONNECTED') ||
    codes.has('ERR_NETWORK')
  ) {
    return 'network'
  }
  if (
    codes.has('ERR_UPDATER_LATEST_VERSION_NOT_FOUND') &&
    /please ensure a production release exists/i.test(details.technicalMessage)
  ) {
    return 'no-releases'
  }
  if (details.statusCodes.some((statusCode) => [401, 403, 404].includes(statusCode))) {
    return 'repository-inaccessible'
  }
  if (stage === 'download') return 'download-failed'
  if (stage === 'install') return 'install-failed'
  return 'check-failed'
}

export function updateErrorMessage(errorCode) {
  return UPDATE_ERROR_MESSAGES[errorCode] ?? UPDATE_ERROR_MESSAGES['check-failed']
}

export function getSafeTechnicalMessage(error, secret = '') {
  const details = getErrorDetails(error)
  let message = details.technicalMessage
  if (secret) message = message.replaceAll(secret, '[REDACTED]')
  return message
    .replace(/(authorization\s*:\s*bearer\s+)[^\s,;]+/gi, '$1[REDACTED]')
    .replace(/([?&](?:access_token|token)=)[^&\s]+/gi, '$1[REDACTED]')
    .slice(0, 2_000)
}
