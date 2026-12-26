/* eslint @typescript-eslint/explicit-function-return-type: off */
import assert from 'node:assert/strict'
import test from 'node:test'
import {
  classifyUpdateError,
  getSafeTechnicalMessage,
  updateErrorMessage
} from '../src/main/services/update-error-classifier.mjs'

test('maps updater codes to user-facing causes', () => {
  const cases = [
    [{ code: 'ERR_UPDATER_NO_PUBLISHED_VERSIONS' }, 'check', 'no-releases'],
    [{ code: 'ERR_UPDATER_CHANNEL_FILE_NOT_FOUND' }, 'check', 'metadata-missing'],
    [{ code: 'ERR_UPDATER_INVALID_UPDATE_INFO' }, 'check', 'metadata-invalid'],
    [{ code: 'ERR_UPDATER_INVALID_VERSION' }, 'check', 'metadata-invalid'],
    [{ code: 'ENOTFOUND' }, 'check', 'network'],
    [{ statusCode: 404 }, 'check', 'repository-inaccessible'],
    [new Error('socket error'), 'download', 'download-failed'],
    [new Error('installer failed'), 'install', 'install-failed']
  ]

  for (const [error, stage, expected] of cases) {
    assert.equal(classifyUpdateError(error, stage), expected)
    assert.ok(updateErrorMessage(expected).length > 0)
  }
})

test('redacts tokens and authorization headers from technical log messages', () => {
  const error = new Error(
    'Request failed https://example.test/?access_token=secret with Authorization: Bearer abc'
  )
  const safe = getSafeTechnicalMessage(error, 'secret')
  assert.equal(safe.includes('secret'), false)
  assert.equal(safe.includes('Bearer abc'), false)
  assert.match(safe, /\[REDACTED\]/)
  assert.match(updateErrorMessage('cancelled'), /cancelada/i)
})
