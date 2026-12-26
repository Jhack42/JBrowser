import { constants, createHash, createPublicKey, verify } from 'crypto'

const magic = Buffer.from('Cr24')
const signedDataPrefix = Buffer.from('CRX3 SignedData\0', 'utf8')
const maximumHeaderSize = 1024 * 1024
const maximumProofCount = 32

interface ProtoField {
  number: number
  wireType: number
  bytes?: Buffer
}

interface SignatureProof {
  publicKey: Buffer
  signature: Buffer
  algorithm: 'rsa' | 'ecdsa'
}

export interface VerifiedCrx3 {
  extensionId: string
  publicKey: Buffer
  archive: Buffer
}

function readVarint(buffer: Buffer, offset: number): { value: number; nextOffset: number } {
  let value = 0n
  let shift = 0n
  for (let index = 0; index < 10; index += 1) {
    if (offset >= buffer.length) throw new Error('El encabezado CRX3 está truncado.')
    const byte = buffer[offset]
    offset += 1
    value |= BigInt(byte & 0x7f) << shift
    if ((byte & 0x80) === 0) {
      if (value > BigInt(Number.MAX_SAFE_INTEGER)) {
        throw new Error('El encabezado CRX3 contiene un campo demasiado grande.')
      }
      return { value: Number(value), nextOffset: offset }
    }
    shift += 7n
  }
  throw new Error('El encabezado CRX3 contiene una varint inválida.')
}

function parseProto(buffer: Buffer): ProtoField[] {
  const fields: ProtoField[] = []
  let offset = 0
  while (offset < buffer.length) {
    const tag = readVarint(buffer, offset)
    offset = tag.nextOffset
    const number = Math.floor(tag.value / 8)
    const wireType = tag.value & 7
    if (number === 0) throw new Error('El encabezado CRX3 contiene un campo protobuf inválido.')

    if (wireType === 0) {
      const value = readVarint(buffer, offset)
      offset = value.nextOffset
      fields.push({ number, wireType })
    } else if (wireType === 1 || wireType === 5) {
      const width = wireType === 1 ? 8 : 4
      if (offset + width > buffer.length) throw new Error('El encabezado CRX3 está truncado.')
      offset += width
    } else if (wireType === 2) {
      const length = readVarint(buffer, offset)
      offset = length.nextOffset
      if (length.value > buffer.length - offset) {
        throw new Error('El encabezado CRX3 contiene un campo truncado.')
      }
      fields.push({
        number,
        wireType,
        bytes: buffer.subarray(offset, offset + length.value)
      })
      offset += length.value
    } else {
      throw new Error('El encabezado CRX3 usa un tipo protobuf no compatible.')
    }
  }
  return fields
}

function getExtensionIdFromBytes(bytes: Buffer): string {
  if (bytes.length !== 16) throw new Error('El identificador CRX3 no tiene el tamaño esperado.')
  let extensionId = ''
  for (const byte of bytes) {
    extensionId += String.fromCharCode(97 + (byte >> 4), 97 + (byte & 0x0f))
  }
  return extensionId
}

export function getExtensionIdFromPublicKey(publicKey: Buffer): string {
  return getExtensionIdFromBytes(createHash('sha256').update(publicKey).digest().subarray(0, 16))
}

function parseProof(field: ProtoField, algorithm: SignatureProof['algorithm']): SignatureProof {
  if (!field.bytes) throw new Error('La firma CRX3 está mal formada.')
  let publicKey: Buffer | undefined
  let signature: Buffer | undefined
  for (const item of parseProto(field.bytes)) {
    if (item.number === 1 && item.wireType === 2 && item.bytes) {
      if (publicKey) throw new Error('La firma CRX3 contiene claves duplicadas.')
      publicKey = item.bytes
    }
    if (item.number === 2 && item.wireType === 2 && item.bytes) {
      if (signature) throw new Error('La firma CRX3 contiene firmas duplicadas.')
      signature = item.bytes
    }
  }
  if (!publicKey?.length || !signature?.length || publicKey.length > 16_384 || signature.length > 16_384) {
    throw new Error('La firma CRX3 está incompleta o supera el tamaño permitido.')
  }
  return { publicKey, signature, algorithm }
}

function verifyProofSignature(proof: SignatureProof, signedPayload: Buffer): boolean {
  const key = createPublicKey({ key: proof.publicKey, format: 'der', type: 'spki' })
  if (proof.algorithm === 'rsa') {
    if (key.asymmetricKeyType !== 'rsa') {
      throw new Error('La prueba RSA CRX3 no contiene una clave RSA.')
    }
    return (
      verify(
        'sha256',
        signedPayload,
        { key, padding: constants.RSA_PKCS1_PADDING },
        proof.signature
      ) ||
      verify(
        'sha256',
        signedPayload,
        {
          key,
          padding: constants.RSA_PKCS1_PSS_PADDING,
          saltLength: 32
        },
        proof.signature
      )
    )
  }
  if (key.asymmetricKeyType !== 'ec') {
    throw new Error('La prueba ECDSA CRX3 no contiene una clave de curva elíptica.')
  }
  return verify('sha256', signedPayload, key, proof.signature)
}

export function verifyCrx3(buffer: Buffer, expectedExtensionId?: string): VerifiedCrx3 {
  if (buffer.length < 12 || !buffer.subarray(0, 4).equals(magic)) {
    throw new Error('El archivo no tiene una cabecera CRX válida.')
  }
  if (buffer.readUInt32LE(4) !== 3) {
    throw new Error('Solo se admiten paquetes CRX3; CRX2 no es compatible.')
  }
  const headerSize = buffer.readUInt32LE(8)
  const archiveOffset = 12 + headerSize
  if (headerSize === 0 || headerSize > maximumHeaderSize || archiveOffset >= buffer.length) {
    throw new Error('La cabecera CRX3 está truncada o supera el tamaño permitido.')
  }

  const headerFields = parseProto(buffer.subarray(12, archiveOffset))
  const signedHeaderFields = headerFields.filter(
    (field) => field.number === 10000 && field.wireType === 2
  )
  if (signedHeaderFields.length !== 1) {
    throw new Error('El paquete CRX3 debe contener exactamente un bloque de datos firmados.')
  }
  const signedHeaderField = signedHeaderFields[0]
  if (!signedHeaderField?.bytes) throw new Error('El paquete CRX3 no contiene datos firmados.')
  const signedIds = parseProto(signedHeaderField.bytes).filter(
    (field) => field.number === 1 && field.wireType === 2
  )
  if (signedIds.length !== 1) {
    throw new Error('El paquete CRX3 debe contener exactamente un identificador firmado.')
  }
  const signedDataField = signedIds[0]
  if (!signedDataField?.bytes || signedDataField.bytes.length !== 16) {
    throw new Error('El paquete CRX3 no contiene un identificador firmado válido.')
  }
  const signedExtensionId = getExtensionIdFromBytes(signedDataField.bytes)
  if (expectedExtensionId && signedExtensionId !== expectedExtensionId) {
    throw new Error('El identificador firmado del paquete no coincide con la extensión solicitada.')
  }

  const proofs = headerFields.flatMap((field) => {
    if ((field.number !== 2 && field.number !== 3) || field.wireType !== 2) return []
    return [parseProof(field, field.number === 2 ? 'rsa' : 'ecdsa')]
  })
  if (!proofs.length || proofs.length > maximumProofCount) {
    throw new Error('El paquete CRX3 no contiene una cantidad válida de firmas.')
  }

  const archive = buffer.subarray(archiveOffset)
  const signedHeaderLength = Buffer.alloc(4)
  signedHeaderLength.writeUInt32LE(signedHeaderField.bytes.length)
  const signedPayload = Buffer.concat([
    signedDataPrefix,
    signedHeaderLength,
    signedHeaderField.bytes,
    archive
  ])
  let publicKey: Buffer | undefined
  for (const proof of proofs) {
    try {
      const isExtensionKey = getExtensionIdFromPublicKey(proof.publicKey) === signedExtensionId
      if (!verifyProofSignature(proof, signedPayload)) {
        throw new Error('La firma de una prueba CRX3 no es válida.')
      }
      if (isExtensionKey) {
        if (publicKey && !publicKey.equals(proof.publicKey)) {
          throw new Error('El paquete contiene claves de extensión ambiguas.')
        }
        publicKey = proof.publicKey
      }
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'error criptográfico desconocido'
      throw new Error(`No se pudo verificar una firma CRX3 válida: ${detail}`, { cause: error })
    }
  }
  if (!publicKey) {
    throw new Error('El paquete CRX3 no contiene una firma vinculada al ID de la extensión.')
  }
  return {
    extensionId: signedExtensionId,
    publicKey,
    archive
  }
}
