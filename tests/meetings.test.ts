import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { saveApplication } from '@/lib/applications'
import { closeDb, getDb } from '@/lib/db'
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

it('accepts a real leap day', () => {
  saveMeeting(dataDir, appId, { ...meeting, date: '2024-02-29' })
  expect(listMeetings(dataDir, appId)[0].date).toBe('2024-02-29')
})

it.each(['2026-02-29', '2026-02-31', '2026-13-01', '10/03/2026', '2026-3-1', 'not a date', ''])(
  'rejects invalid meeting date "%s"',
  (date) => {
    expect(() => saveMeeting(dataDir, appId, { ...meeting, date })).toThrow(
      'Meeting date must be a valid date in YYYY-MM-DD format',
    )
    expect(listMeetings(dataDir, appId)).toEqual([])
  },
)

it('rolls back the meeting, interviewer and earlier gap when a gap name is blank', () => {
  expect(() =>
    saveMeeting(dataDir, appId, {
      ...meeting,
      interviewers: ['Sam'],
      skill_gaps: [{ name: 'SQL' }, { name: ' ' }],
    }),
  ).toThrow('Skill gap name must not be blank')
  const db = getDb(dataDir)
  expect(db.prepare('SELECT id FROM meetings').all()).toEqual([])
  expect(db.prepare('SELECT id FROM interviewers').all()).toEqual([])
  expect(db.prepare('SELECT id FROM skill_gaps').all()).toEqual([])
})

it('reports a missing application when saving a meeting', () => {
  expect(() => saveMeeting(dataDir, appId + 1, meeting)).toThrow('Application not found')
})

it('reports a missing meeting when adding a skill gap', () => {
  expect(() => addSkillGap(dataDir, 1, { name: 'SQL' })).toThrow('Meeting not found')
})

it('requires an explicit note when editing a gap and accepts null to clear it', () => {
  const id = saveMeeting(dataDir, appId, meeting)
  const gap = { name: 'SQL', note: 'Indexes' }
  const gapId = addSkillGap(dataDir, id, gap)
  expect(() => {
    // @ts-expect-error An untyped caller could omit the note.
    updateSkillGap(dataDir, gapId, { name: 'Databases' })
  }).toThrow('Provide a skill gap note or null to clear it')
  expect(listMeetings(dataDir, appId)[0].skill_gaps).toEqual([{ id: gapId, ...gap }])

  updateSkillGap(dataDir, gapId, { name: 'Databases', note: null })
  expect(listMeetings(dataDir, appId)[0].skill_gaps).toEqual([
    { id: gapId, name: 'Databases', note: null },
  ])
})
