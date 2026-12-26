export type PresetBackgroundId = 'aurora' | 'nebula' | 'sunset' | 'ocean'
export type HomeBackgroundFit = 'cover' | 'contain'

export type HomeBackgroundSelection =
  { kind: 'preset'; id: PresetBackgroundId } | { kind: 'media'; id: string }

export interface HomeBackgroundMedia {
  id: string
  name: string
  type: 'image' | 'video'
  mimeType: string
  createdAt: number
  blob: Blob
}

export const backgroundPresets: {
  id: PresetBackgroundId
  name: string
  description: string
}[] = [
  { id: 'aurora', name: 'Aurora', description: 'Verde y azul en movimiento' },
  { id: 'nebula', name: 'Nebulosa', description: 'Violeta con luz difusa' },
  { id: 'sunset', name: 'Atardecer', description: 'Tonos cálidos y profundos' },
  { id: 'ocean', name: 'Abismo', description: 'Azul nocturno sereno' }
]
