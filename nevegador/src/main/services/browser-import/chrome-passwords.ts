export interface PasswordImportAvailability {
  available: false
  message: string
}

export function getChromePasswordImportAvailability(): PasswordImportAvailability {
  return {
    available: false,
    message:
      'No se importan contraseñas: este navegador aún no tiene una bóveda cifrada compatible con el almacén del sistema operativo.'
  }
}
