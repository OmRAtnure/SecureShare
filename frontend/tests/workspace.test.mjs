import test from 'node:test'
import assert from 'node:assert/strict'
import { allPages, safeFilename } from '../src/services/api.js'
import { fileType } from '../src/services/format.js'

test('counts include every page, including an exact page boundary', async () => {
  const offsets = []
  const rows = await allPages('/files', undefined, async (_, { params }) => {
    offsets.push(params.offset)
    return params.offset < 400 ? Array(200).fill({}) : []
  })
  assert.equal(rows.length, 400)
  assert.deepEqual(offsets, [0, 200, 400])
})
test('a failed later page never yields a misleading partial count', async () => {
  await assert.rejects(allPages('/files', undefined, async (_, { params }) => {
    if (params.offset) throw new Error('Offline')
    return Array(200).fill({})
  }), /Offline/)
})
test('download names discard paths, reserved names and control characters', () => {
  assert.equal(safeFilename('../notes/日本語.pdf'), '日本語.pdf')
  assert.equal(safeFilename('C:\\temp\\NUL.txt'), 'download')
  assert.equal(safeFilename('..'), 'download')
  assert.equal(safeFilename('my\nfile?.txt'), 'myfile_.txt')
})
test('file filters use case-insensitive extensions', () => {
  assert.equal(fileType('budget.XLSX'), 'Spreadsheet')
  assert.equal(fileType('no-extension'), 'Other')
})
