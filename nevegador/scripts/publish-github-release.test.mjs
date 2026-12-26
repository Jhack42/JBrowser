/* eslint @typescript-eslint/explicit-function-return-type: off */
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { publishRelease, validateReleaseArtifacts } from './publish-github-release.mjs'

const VERSION = '1.0.3'
const INSTALLER = `Navegador-Setup-${VERSION}.exe`

async function createArtifacts() {
  const directory = await mkdtemp(join(tmpdir(), 'navegador-release-test-'))
  const installerContents = Buffer.from('fake installer fixture')
  const sha512 = createHash('sha512').update(installerContents).digest('base64')
  await writeFile(join(directory, INSTALLER), installerContents)
  await writeFile(join(directory, `${INSTALLER}.blockmap`), 'fake blockmap fixture')
  await writeFile(
    join(directory, 'latest.yml'),
    [
      `version: ${VERSION}`,
      'files:',
      `  - url: ${INSTALLER}`,
      `    sha512: ${sha512}`,
      `    size: ${installerContents.length}`,
      `path: ${INSTALLER}`,
      `sha512: ${sha512}`,
      ''
    ].join('\n')
  )
  return { directory, installerContents }
}

function createFetchMock({ releaseList = [], releases = [] } = {}) {
  const calls = []
  const fetchImpl = async (input, options = {}) => {
    const url = new URL(input)
    const path = `${url.pathname}${url.search}`
    const method = options.method ?? 'GET'
    calls.push({ path, method, body: options.body ? JSON.parse(options.body) : undefined })
    let response

    if (
      path === '/repos/Jhack42/navegador-releases/releases?per_page=100&page=1' &&
      method === 'GET'
    ) {
      response = releaseList
    } else if (path === '/repos/Jhack42/navegador-releases/releases' && method === 'POST') {
      const data = JSON.parse(options.body)
      response = {
        id: 42,
        tag_name: data.tag_name,
        draft: data.draft,
        prerelease: data.prerelease,
        upload_url:
          'https://uploads.github.com/repos/Jhack42/navegador-releases/releases/42/assets{?name,label}',
        assets: []
      }
      releases.splice(0, releases.length, response)
      releaseList.splice(0, releaseList.length, response)
    } else {
      const deleteReleaseMatch = /^\/repos\/Jhack42\/navegador-releases\/releases\/(\d+)$/.exec(
        path
      )
      const deleteAssetMatch =
        /^\/repos\/Jhack42\/navegador-releases\/releases\/assets\/(\d+)$/.exec(path)
      if (deleteReleaseMatch && method === 'DELETE') {
        releases.splice(
          0,
          releases.length,
          ...releases.filter((release) => release.id !== Number(deleteReleaseMatch[1]))
        )
        releaseList.splice(
          0,
          releaseList.length,
          ...releaseList.filter((release) => release.id !== Number(deleteReleaseMatch[1]))
        )
        response = undefined
      } else if (deleteAssetMatch && method === 'DELETE') {
        for (const release of releases) {
          release.assets = release.assets.filter(
            (asset) => asset.id !== Number(deleteAssetMatch[1])
          )
        }
        response = undefined
      } else {
        const match =
          /^\/repos\/Jhack42\/navegador-releases\/releases\/(\d+)(?:\/assets(?:\?per_page=100&page=\d+)?)?$/.exec(
            path
          )
        if (!match) throw new Error(`Unexpected mock request: ${method} ${path}`)
        const release = releases.find((item) => item.id === Number(match[1]))
        if (!release) throw new Error(`Missing mock release: ${path}`)
        if (path.includes('/assets?per_page=100&page=') && method === 'GET') {
          response = release.assets
        } else if (method === 'PATCH') {
          Object.assign(release, JSON.parse(options.body))
          response = release
        } else if (method === 'GET') {
          response = release
        } else {
          throw new Error(`Unexpected mock request: ${method} ${path}`)
        }
      }
    }

    return {
      ok: true,
      status: 200,
      text: async () => (response === undefined ? '' : JSON.stringify(response))
    }
  }
  return { calls, fetchImpl }
}

test('validates version, installer hash, size, and required filenames in latest.yml', async () => {
  const { directory } = await createArtifacts()
  try {
    const artifacts = await validateReleaseArtifacts(VERSION, directory)
    assert.deepEqual(
      artifacts.map((artifact) => artifact.name),
      [INSTALLER, `${INSTALLER}.blockmap`, 'latest.yml']
    )
    await writeFile(join(directory, 'latest.yml'), 'version: 1.0.2\n')
    await assert.rejects(validateReleaseArtifacts(VERSION, directory), /latest\.yml/)
    const { calls, fetchImpl } = createFetchMock()
    await assert.rejects(
      publishRelease({
        version: VERSION,
        releaseDirectory: directory,
        token: 'test-token',
        fetchImpl
      }),
      /latest\.yml/
    )
    assert.equal(calls.length, 0)
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

test('creates one draft, verifies all assets, and publishes it only at the end', async () => {
  const { directory } = await createArtifacts()
  const releases = []
  const { calls, fetchImpl } = createFetchMock({ releases })
  const uploadImpl = async ({ artifact }) => {
    releases[0].assets.push({
      id: releases[0].assets.length + 1,
      name: artifact.name,
      size: artifact.size,
      state: 'uploaded',
      digest: `sha256:${artifact.sha256}`
    })
  }
  try {
    const result = await publishRelease({
      version: VERSION,
      releaseDirectory: directory,
      token: 'test-token',
      fetchImpl,
      uploadImpl
    })
    assert.equal(result.tag, `v${VERSION}`)
    assert.equal(releases.length, 1)
    assert.equal(releases[0].draft, false)
    assert.deepEqual(
      releases[0].assets.map((asset) => asset.name),
      [INSTALLER, `${INSTALLER}.blockmap`, 'latest.yml']
    )
    const finalPatch = calls.filter((call) => call.method === 'PATCH').at(-1)
    assert.equal(finalPatch.body.draft, false)

    const retry = await publishRelease({
      version: VERSION,
      releaseDirectory: directory,
      token: 'test-token',
      fetchImpl,
      uploadImpl
    })
    assert.equal(retry.unchanged, true)
    assert.equal(releases.length, 1)
    assert.equal(calls.filter((call) => call.method === 'POST').length, 1)
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

test('refuses to create or alter a release when duplicate tags already exist', async () => {
  const { directory } = await createArtifacts()
  const duplicates = [
    { id: 1, tag_name: `v${VERSION}`, draft: true },
    { id: 2, tag_name: `v${VERSION}`, draft: true }
  ]
  const { calls, fetchImpl } = createFetchMock({ releaseList: duplicates })
  try {
    await assert.rejects(
      publishRelease({
        version: VERSION,
        releaseDirectory: directory,
        token: 'test-token',
        fetchImpl,
        uploadImpl: async () => assert.fail('must not upload when duplicate releases exist')
      }),
      /Resuelve los duplicados/
    )
    assert.equal(
      calls.some((call) => call.method === 'POST' || call.method === 'PATCH'),
      false
    )
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

test('repairs assets on the existing release instead of creating a second release', async () => {
  const { directory } = await createArtifacts()
  const artifacts = await validateReleaseArtifacts(VERSION, directory)
  const release = {
    id: 8,
    tag_name: `v${VERSION}`,
    draft: false,
    prerelease: false,
    upload_url:
      'https://uploads.github.com/repos/Jhack42/navegador-releases/releases/8/assets{?name,label}',
    assets: artifacts.map((artifact, index) => ({
      id: index + 1,
      name: artifact.name,
      size: artifact.size,
      state: 'uploaded',
      digest:
        artifact.name === `${INSTALLER}.blockmap`
          ? 'sha256:wrong-content'
          : `sha256:${artifact.sha256}`
    }))
  }
  const releases = [release]
  const { calls, fetchImpl } = createFetchMock({ releaseList: releases, releases })
  const uploadImpl = async ({ artifact }) => {
    const target = releases[0]
    target.assets.push({
      id: 20 + target.assets.length,
      name: artifact.name,
      size: artifact.size,
      state: 'uploaded',
      digest: `sha256:${artifact.sha256}`
    })
  }
  try {
    const result = await publishRelease({
      version: VERSION,
      releaseDirectory: directory,
      token: 'test-token',
      fetchImpl,
      uploadImpl
    })
    assert.equal(result.releaseId, 8)
    assert.equal(releases.length, 1)
    assert.equal(release.draft, false)
    assert.equal(
      calls.some((call) => call.method === 'POST'),
      false
    )
    assert.equal(
      calls.some((call) => call.method === 'DELETE'),
      true
    )
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})
