/* eslint @typescript-eslint/explicit-function-return-type: off */
import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { readFile, stat } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import https from 'node:https'

const OWNER = 'Jhack42'
const REPOSITORY = 'navegador-releases'
const API_BASE = 'https://api.github.com'
const API_VERSION = '2026-03-10'
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')

function messageOf(error) {
  const message = error instanceof Error ? error.message : String(error)
  const token = process.env.GH_TOKEN
  return (token ? message.replaceAll(token, '[REDACTED]') : message)
    .replace(/(authorization\s*:\s*bearer\s+)[^\s,;]+/gi, '$1[REDACTED]')
    .slice(0, 2_000)
}

function scalar(value) {
  const trimmed = value.trim()
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    return trimmed.slice(1, -1)
  }
  return trimmed
}

function parseLatestYaml(contents, version, installerName, installer) {
  const values = new Map()
  let installerEntry
  let insideInstallerEntry = false

  for (const line of contents.split(/\r?\n/)) {
    const topLevel = /^([A-Za-z][\w-]*):\s*(.*)$/.exec(line)
    if (topLevel) {
      values.set(topLevel[1], scalar(topLevel[2]))
      insideInstallerEntry = false
      continue
    }

    const fileEntry = /^ {2}- url:\s*(.+)$/.exec(line)
    if (fileEntry) {
      insideInstallerEntry = scalar(fileEntry[1]) === installerName
      if (insideInstallerEntry) installerEntry = new Map()
      continue
    }

    if (insideInstallerEntry) {
      const property = /^ {4}([A-Za-z][\w-]*):\s*(.*)$/.exec(line)
      if (property) installerEntry?.set(property[1], scalar(property[2]))
    }
  }

  if (values.get('version') !== version || values.get('path') !== installerName) {
    throw new Error(`latest.yml no corresponde con la versión ${version} y el instalador esperado.`)
  }
  if (
    !installerEntry ||
    installerEntry.get('sha512') !== installer.sha512 ||
    Number(installerEntry.get('size')) !== installer.size ||
    values.get('sha512') !== installer.sha512
  ) {
    throw new Error('latest.yml no contiene el SHA-512 y el tamaño correctos del instalador.')
  }
}

async function hashFile(path) {
  const sha256 = createHash('sha256')
  const sha512 = createHash('sha512')
  for await (const chunk of createReadStream(path)) {
    sha256.update(chunk)
    sha512.update(chunk)
  }
  return {
    sha256: sha256.digest('hex'),
    sha512: sha512.digest('base64')
  }
}

export async function validateReleaseArtifacts(version, releaseDirectory) {
  if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.test(version)) {
    throw new Error(`Versión SemVer inválida: ${version}`)
  }

  const installerName = `Navegador-Setup-${version}.exe`
  const names = [installerName, `${installerName}.blockmap`, 'latest.yml']
  const artifacts = []

  for (const name of names) {
    const path = resolve(releaseDirectory, name)
    const details = await stat(path).catch(() => undefined)
    if (!details?.isFile() || details.size === 0) {
      throw new Error(`No se encontró el artefacto requerido o está vacío: ${name}`)
    }
    const hashes = await hashFile(path)
    artifacts.push({ name, path, size: details.size, ...hashes })
  }

  const installer = artifacts[0]
  const latest = await readFile(artifacts[2].path, 'utf8')
  parseLatestYaml(latest, version, installerName, installer)
  return artifacts
}

function createApiRequest(token, fetchImpl) {
  return async (path, { method = 'GET', body } = {}) => {
    const response = await fetchImpl(`${API_BASE}${path}`, {
      method,
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'X-GitHub-Api-Version': API_VERSION,
        ...(body ? { 'Content-Type': 'application/json' } : {})
      },
      ...(body ? { body: JSON.stringify(body) } : {})
    })
    const text = await response.text()
    if (!response.ok) {
      throw new Error(
        `GitHub API ${method} ${path} respondió HTTP ${response.status}: ${text.slice(0, 500)}`
      )
    }
    return text ? JSON.parse(text) : undefined
  }
}

async function listReleases(request) {
  const releases = []
  for (let page = 1; page <= 100; page += 1) {
    const result = await request(`/repos/${OWNER}/${REPOSITORY}/releases?per_page=100&page=${page}`)
    if (!Array.isArray(result)) throw new Error('GitHub devolvió una lista de Releases inválida.')
    releases.push(...result)
    if (result.length < 100) return releases
  }
  throw new Error('La consulta superó el límite de paginación de Releases.')
}

function releasesForTag(releases, tag) {
  return releases.filter((release) => release.tag_name === tag)
}

function assertUniqueRelease(releases, tag) {
  const matches = releasesForTag(releases, tag)
  if (matches.length > 1) {
    const ids = matches.map((release) => release.id).join(', ')
    throw new Error(
      `Hay ${matches.length} Releases existentes para ${tag} (IDs: ${ids}); no se modificó ninguna. Resuelve los duplicados antes de reintentar.`
    )
  }
  return matches[0]
}

async function fetchRelease(request, releaseId) {
  return request(`/repos/${OWNER}/${REPOSITORY}/releases/${releaseId}`)
}

async function fetchAssets(request, releaseId) {
  const assets = []
  for (let page = 1; page <= 100; page += 1) {
    const result = await request(
      `/repos/${OWNER}/${REPOSITORY}/releases/${releaseId}/assets?per_page=100&page=${page}`
    )
    if (!Array.isArray(result)) throw new Error('GitHub devolvió una lista de assets inválida.')
    assets.push(...result)
    if (result.length < 100) return assets
  }
  throw new Error('La consulta superó el límite de paginación de assets.')
}

async function hashRemoteAsset(asset, token, fetchImpl) {
  const response = await fetchImpl(asset.url, {
    headers: {
      Accept: 'application/octet-stream',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': API_VERSION
    },
    redirect: 'follow'
  })
  if (!response.ok || !response.body) {
    throw new Error(`No se pudo verificar el asset remoto ${asset.name} (HTTP ${response.status}).`)
  }
  const hash = createHash('sha256')
  let size = 0
  for await (const chunk of response.body) {
    const buffer = Buffer.from(chunk)
    hash.update(buffer)
    size += buffer.length
  }
  return { sha256: hash.digest('hex'), size }
}

async function assetMatches(asset, artifact, token, fetchImpl) {
  if (asset.state !== 'uploaded' || asset.size !== artifact.size) return false
  if (typeof asset.digest === 'string' && asset.digest.startsWith('sha256:')) {
    return asset.digest.slice('sha256:'.length) === artifact.sha256
  }
  const remote = await hashRemoteAsset(asset, token, fetchImpl)
  return remote.sha256 === artifact.sha256 && remote.size === artifact.size
}

async function releaseHasArtifacts(release, artifacts, request, token, fetchImpl) {
  const assets = await fetchAssets(request, release.id)
  for (const artifact of artifacts) {
    const matches = assets.filter((asset) => asset.name === artifact.name)
    if (matches.length !== 1 || !(await assetMatches(matches[0], artifact, token, fetchImpl))) {
      return false
    }
  }
  return true
}

function uploadReleaseAsset({ release, artifact, token }) {
  const uploadUrl = release.upload_url.replace(/\{\?.*$/, '')
  const url = new URL(uploadUrl)
  if (url.protocol !== 'https:' || url.hostname !== 'uploads.github.com') {
    throw new Error('GitHub devolvió una URL de carga no válida.')
  }
  url.searchParams.set('name', artifact.name)

  return new Promise((resolve, reject) => {
    const request = https.request(
      url,
      {
        method: 'POST',
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: `Bearer ${token}`,
          'X-GitHub-Api-Version': API_VERSION,
          'Content-Type': 'application/octet-stream',
          'Content-Length': artifact.size
        }
      },
      (response) => {
        const chunks = []
        response.on('data', (chunk) => chunks.push(chunk))
        response.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8')
          if (response.statusCode !== 201) {
            reject(
              new Error(
                `GitHub no aceptó ${artifact.name} (HTTP ${response.statusCode ?? 'desconocido'}): ${text.slice(0, 500)}`
              )
            )
            return
          }
          try {
            resolve(JSON.parse(text))
          } catch {
            reject(new Error(`GitHub devolvió una respuesta inválida al cargar ${artifact.name}.`))
          }
        })
      }
    )
    request.on('error', reject)
    const file = createReadStream(artifact.path)
    file.on('error', (error) => request.destroy(error))
    file.pipe(request)
  })
}

async function replaceExpectedAssets(release, artifacts, request, token, fetchImpl, uploadImpl) {
  let assets = await fetchAssets(request, release.id)
  for (const artifact of artifacts) {
    const existing = assets.filter((asset) => asset.name === artifact.name)
    if (existing.length > 1) {
      throw new Error(`La Release contiene assets duplicados con el nombre ${artifact.name}.`)
    }
    if (existing.length === 1 && (await assetMatches(existing[0], artifact, token, fetchImpl))) {
      continue
    }
    for (const asset of existing) {
      await request(`/repos/${OWNER}/${REPOSITORY}/releases/assets/${asset.id}`, {
        method: 'DELETE'
      })
    }
    await uploadImpl({ release, artifact, token })
    assets = await fetchAssets(request, release.id)
  }
}

export async function publishRelease({
  version,
  releaseDirectory,
  token,
  fetchImpl = globalThis.fetch,
  uploadImpl = uploadReleaseAsset
}) {
  if (!token) throw new Error('Falta la variable protegida GH_TOKEN.')
  const tag = `v${version}`
  const artifacts = await validateReleaseArtifacts(version, releaseDirectory)
  const request = createApiRequest(token, fetchImpl)
  let release = assertUniqueRelease(await listReleases(request), tag)
  let createdByThisRun = false

  if (!release) {
    release = assertUniqueRelease(await listReleases(request), tag)
    if (!release) {
      try {
        release = await request(`/repos/${OWNER}/${REPOSITORY}/releases`, {
          method: 'POST',
          body: { tag_name: tag, name: tag, draft: true, prerelease: false }
        })
        createdByThisRun = true
      } catch (createError) {
        release = assertUniqueRelease(await listReleases(request), tag)
        if (!release) throw createError
      }
    }
  }

  try {
    if (release.tag_name !== tag) {
      throw new Error(`GitHub devolvió una Release que no corresponde con ${tag}.`)
    }
    if (
      !release.draft &&
      !release.prerelease &&
      (await releaseHasArtifacts(release, artifacts, request, token, fetchImpl))
    ) {
      return { tag, releaseId: release.id, unchanged: true }
    }
    if (release.immutable) {
      throw new Error(`La Release ${tag} es inmutable y sus assets requieren cambios.`)
    }

    if (!release.draft) {
      await request(`/repos/${OWNER}/${REPOSITORY}/releases/${release.id}`, {
        method: 'PATCH',
        body: { draft: true }
      })
      release = await fetchRelease(request, release.id)
      if (!release.draft)
        throw new Error(`No se pudo poner ${tag} en estado seguro de actualización.`)
    }

    await replaceExpectedAssets(release, artifacts, request, token, fetchImpl, uploadImpl)
    release = await fetchRelease(request, release.id)
    if (!(await releaseHasArtifacts(release, artifacts, request, token, fetchImpl))) {
      throw new Error(`La verificación de los tres assets de ${tag} no fue satisfactoria.`)
    }

    await request(`/repos/${OWNER}/${REPOSITORY}/releases/${release.id}`, {
      method: 'PATCH',
      body: { draft: false, prerelease: false, make_latest: 'true' }
    })
    release = await fetchRelease(request, release.id)
    if (release.draft || release.prerelease) {
      throw new Error(`GitHub no dejó ${tag} como Release estable publicada.`)
    }
    if (!(await releaseHasArtifacts(release, artifacts, request, token, fetchImpl))) {
      throw new Error(`La Release publicada ${tag} no contiene los tres assets verificados.`)
    }

    const finalMatches = releasesForTag(await listReleases(request), tag)
    if (finalMatches.length !== 1 || finalMatches[0].draft || finalMatches[0].prerelease) {
      throw new Error(
        `La verificación final no encontró exactamente una Release estable publicada para ${tag}.`
      )
    }
    return { tag, releaseId: release.id, unchanged: false }
  } catch (error) {
    if (createdByThisRun) {
      try {
        const current = await fetchRelease(request, release.id)
        if (current.draft) {
          await request(`/repos/${OWNER}/${REPOSITORY}/releases/${release.id}`, {
            method: 'DELETE'
          })
        }
      } catch (cleanupError) {
        console.error(
          `[release-publisher] No se pudo limpiar el borrador incompleto: ${messageOf(cleanupError)}`
        )
      }
    }
    throw error
  }
}

async function main() {
  if (process.env.CI !== 'true' || !process.env.CI_COMMIT_TAG) {
    throw new Error(
      'La publicación solo se permite desde un pipeline GitLab activado por una etiqueta.'
    )
  }
  const packageJson = JSON.parse(await readFile(resolve(ROOT, 'package.json'), 'utf8'))
  if (process.env.CI_COMMIT_TAG !== `v${packageJson.version}`) {
    throw new Error(
      `La etiqueta de CI no coincide con la versión ${packageJson.version} de package.json.`
    )
  }
  const result = await publishRelease({
    version: packageJson.version,
    releaseDirectory: resolve(ROOT, 'release'),
    token: process.env.GH_TOKEN
  })
  console.log(
    `${result.unchanged ? 'Release ya verificada' : 'Release publicada'}: ${result.tag} (ID ${result.releaseId})`
  )
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(`[release-publisher] ${messageOf(error)}`)
    process.exitCode = 1
  })
}
