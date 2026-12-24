import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { saveApplication } from '@/lib/applications'
import { closeDb } from '@/lib/db'
import {
  addSkillGap,
  listMeetings,
  removeSkillGap,
  saveMeeting,
  updateSkillGap,
} from '@/lib/meetings'

let dataDir: string
let appId: number
const meeting = { date: '2026-03-10', type: 'technical', note: 'Code review' }

beforeEach(async () => {
  dataDir = mkdtempSync(join(tmpdir(), 'jobtrail-test-'))
  appId = await saveApplication(dataDir, { company_name: 'Example Co', files: [] })
})

afterEach(() => {
  closeDb(dataDir)
  rmSync(dataDir, { recursive: true, force: true })
})

it('reads each meeting with its own interviewers and gaps, newest date first', () => {
  const later = {
    ...meeting,
    interviewers: ['Sam', 'Jo'],
    skill_gaps: [
      { name: 'SQL', note: 'Indexes' },
      { name: 'CSS', note: 'Grid' },
    ],
  }
  const earlier = {
    date: '2026-02-01',
    type: 'phone screen',
    note: 'First call',
    interviewers: ['Ali', 'Lee'],
    skill_gaps: [
      { name: 'Git', note: 'Rebase' },
      { name: 'Testing', note: 'Mocks' },
    ],
  }
  const laterId = saveMeeting(dataDir, appId, later)
  const earlierId = saveMeeting(dataDir, appId, earlier)
  closeDb(dataDir)
  expect(listMeetings(dataDir, appId)).toMatchObject([
    { ...later, id: laterId },
    { ...earlier, id: earlierId },
  ])
})

it('edits and removes duplicate gaps independently across reloads', () => {
  const id = saveMeeting(dataDir, appId, meeting)
  const first = addSkillGap(dataDir, id, { name: 'CSS' })
  const second = addSkillGap(dataDir, id, { name: 'CSS' })
  expect(listMeetings(dataDir, appId)[0].skill_gaps).toEqual([
    { id: first, name: 'CSS', note: null },
    { id: second, name: 'CSS', note: null },
  ])
  const edited = { name: 'CSS grid', note: 'Practice' }
  updateSkillGap(dataDir, first, edited)
  closeDb(dataDir)
  expect(listMeetings(dataDir, appId)[0].skill_gaps).toEqual([
    { id: first, ...edited },
    { id: second, name: 'CSS', note: null },
  ])

  removeSkillGap(dataDir, second)
  closeDb(dataDir)
  expect(listMeetings(dataDir, appId)[0].skill_gaps).toEqual([{ id: first, ...edited }])
})

it('preserves a 50,000-character meeting note after reopening the database', () => {
  const note = 'a\nbcd'.repeat(10_000)
  saveMeeting(dataDir, appId, { ...meeting, note })
  closeDb(dataDir)
  expect(listMeetings(dataDir, appId)[0].note).toBe(note)
})
