import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { deleteApplication, saveApplication, updateStatus } from '@/lib/applications'
import { closeDb, getDb } from '@/lib/db'
import { saveMeeting } from '@/lib/meetings'
import type { FileLike } from '@/lib/files'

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
