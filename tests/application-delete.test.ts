import { mkdtempSync, readFileSync, readdirSync, rmSync, unlinkSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  deleteApplication,
  getApplication,
  saveApplication,
  updateStatus,
} from '@/lib/applications'
import { closeDb, getDb } from '@/lib/db'
import { saveMeeting } from '@/lib/meetings'
import type { FileLike } from '@/lib/files'

vi.mock('fs', async (importOriginal) => {
  const fs = await importOriginal<typeof import('fs')>()
  return { ...fs, unlinkSync: vi.fn(fs.unlinkSync) }
})

let dataDir: string

const file: FileLike = {
  name: 'resume.pdf',
  type: 'application/pdf',
  async arrayBuffer() {
    const content = Buffer.from('fake resume bytes')
    return content.buffer.slice(
      content.byteOffset,
      content.byteOffset + content.byteLength,
    ) as ArrayBuffer
  },
}

beforeEach(() => {
  dataDir = mkdtempSync(join(tmpdir(), 'jobtrail-delete-test-'))
})

afterEach(() => {
  vi.mocked(unlinkSync).mockRestore()
  closeDb(dataDir)
  rmSync(dataDir, { recursive: true, force: true })
})

it('deletes an application and all related rows and files but keeps its company', async () => {
  const appId = await saveApplication(dataDir, {
    company_name: 'Example Company',
    files: [file],
  })
  updateStatus(dataDir, appId, 'interview')
  const meetingId = saveMeeting(dataDir, appId, {
    date: '2026-12-01',
    type: 'technical',
    note: 'Discussed architecture',
    interviewers: ['Alex'],
    skill_gaps: [{ name: 'SQL', note: 'Indexes' }],
  })
  expect(meetingId).toBeGreaterThan(0)

  const db = getDb(dataDir)
  const storedId = db
    .prepare('SELECT stored_id FROM documents WHERE application_id = ?')
    .get(appId) as {
    stored_id: string
  }
  expect(readFileSync(join(dataDir, 'uploads', storedId.stored_id)).toString()).toBe(
    'fake resume bytes',
  )

  expect(deleteApplication(dataDir, appId)).toBe(true)
  closeDb(dataDir)

  const reopened = getDb(dataDir)
  for (const table of [
    'applications',
    'status_changes',
    'documents',
    'meetings',
    'interviewers',
    'skill_gaps',
  ]) {
    expect(reopened.prepare(`SELECT id FROM ${table}`).all(), table).toEqual([])
  }
  expect(reopened.prepare('SELECT name FROM companies').all()).toEqual([
    { name: 'Example Company' },
  ])
  expect(readdirSync(join(dataDir, 'uploads'))).toEqual([])
})

it('returns false and leaves data unchanged when the application does not exist', async () => {
  const appId = await saveApplication(dataDir, {
    company_name: 'Keep Company',
    files: [],
  })

  expect(deleteApplication(dataDir, appId + 1)).toBe(false)
  expect(getDb(dataDir).prepare('SELECT id FROM applications').all()).toEqual([{ id: appId }])
  expect(getDb(dataDir).prepare('SELECT name FROM companies').all()).toEqual([
    { name: 'Keep Company' },
  ])
})

it('keeps the rows so deletion can be retried when a stored file cannot be removed', async () => {
  const appId = await saveApplication(dataDir, {
    company_name: 'Retry Company',
    files: [file, { ...file, name: 'cover.pdf' }, { ...file, name: 'letter.pdf' }],
  })
  const storedIds = getApplication(dataDir, appId)!.documents.map((doc) => doc.stored_id)
  const stuckFile = join(dataDir, 'uploads', storedIds[0])

  vi.mocked(unlinkSync).mockImplementationOnce(() => {
    throw Object.assign(new Error(`EACCES: permission denied, unlink '${stuckFile}'`), {
      code: 'EACCES',
    })
  })

  expect(() => deleteApplication(dataDir, appId)).toThrow(
    'Could not delete stored files (EACCES). The application was not deleted.',
  )
  // Every other file was still attempted, and the rows remain for a retry.
  expect(readdirSync(join(dataDir, 'uploads'))).toEqual([storedIds[0]])
  expect(readFileSync(stuckFile).toString()).toBe('fake resume bytes')
  expect(getApplication(dataDir, appId)).not.toBeNull()
  expect(getDb(dataDir).prepare('SELECT id FROM documents').all()).toHaveLength(3)

  vi.mocked(unlinkSync).mockRestore()
  expect(deleteApplication(dataDir, appId)).toBe(true)
  expect(getApplication(dataDir, appId)).toBeNull()
  expect(readdirSync(join(dataDir, 'uploads'))).toEqual([])
  expect(getDb(dataDir).prepare('SELECT name FROM companies').all()).toEqual([
    { name: 'Retry Company' },
  ])
})
