import Database from 'better-sqlite3'
import { getDb } from './db'

export interface SkillGapInput {
  name: string
  note?: string
}

interface SkillGap {
  id: number
  name: string
  note: string | null
}

interface MeetingRow {
  id: number
  date: string
  type: string
  note: string
}

export interface MeetingInput extends Omit<MeetingRow, 'id'> {
  interviewers?: string[]
  skill_gaps?: SkillGapInput[]
}

export interface Meeting extends MeetingRow {
  interviewers: string[]
  skill_gaps: SkillGap[]
}

function requireText(value: string, field: string): string {
  const text = value.trim()
  if (!text) throw new Error(`${field} must not be blank`)
  return text
}

function validateMeetingDate(date: string): string {
  const parsed = new Date(date)
  // JavaScript normalizes some impossible dates, such as February 31, into March.
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    Number.isNaN(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== date
  ) {
    throw new Error('Meeting date must be a valid date in YYYY-MM-DD format')
  }
  return date
}

function insertWithParent(
  parent: 'Application' | 'Meeting',
  insert: () => Database.RunResult,
): number {
  try {
    return Number(insert().lastInsertRowid)
  } catch (error) {
    if (error instanceof Database.SqliteError && error.code === 'SQLITE_CONSTRAINT_FOREIGNKEY') {
      throw new Error(`${parent} not found`, { cause: error })
    }
    throw error
  }
}

export function saveMeeting(dataDir: string, appId: number, input: MeetingInput): number {
  const db = getDb(dataDir)
  return db.transaction(() => {
    const id = insertWithParent('Application', () =>
      db
        .prepare('INSERT INTO meetings (application_id, date, type, note) VALUES (?, ?, ?, ?)')
        .run(
          appId,
          validateMeetingDate(input.date),
          requireText(input.type, 'Meeting type'),
          input.note,
        ),
    )
    const insertInterviewer = db.prepare(
      'INSERT INTO interviewers (meeting_id, name) VALUES (?, ?)',
    )
    for (const name of input.interviewers ?? []) {
      insertInterviewer.run(id, requireText(name, 'Interviewer name'))
    }
    for (const gap of input.skill_gaps ?? []) {
      addSkillGap(dataDir, id, gap)
    }
    return id
  })()
}

export function addSkillGap(dataDir: string, meetingId: number, gap: SkillGapInput): number {
  return insertWithParent('Meeting', () =>
    getDb(dataDir)
      .prepare('INSERT INTO skill_gaps (meeting_id, name, note) VALUES (?, ?, ?)')
      .run(meetingId, requireText(gap.name, 'Skill gap name'), gap.note ?? null),
  )
}

export function updateSkillGap(dataDir: string, id: number, gap: Omit<SkillGap, 'id'>): void {
  if (gap.note === undefined) throw new Error('Provide a skill gap note or null to clear it')
  const result = getDb(dataDir)
    .prepare('UPDATE skill_gaps SET name = ?, note = ? WHERE id = ?')
    .run(requireText(gap.name, 'Skill gap name'), gap.note, id)
  if (!result.changes) throw new Error('Skill gap not found')
}

export function removeSkillGap(dataDir: string, id: number): void {
  const result = getDb(dataDir).prepare('DELETE FROM skill_gaps WHERE id = ?').run(id)
  if (!result.changes) throw new Error('Skill gap not found')
}

export function listMeetings(dataDir: string, appId: number): Meeting[] {
  const db = getDb(dataDir)
  const rows = db
    .prepare<[number], MeetingRow>(
      'SELECT id, date, type, note FROM meetings WHERE application_id = ? ORDER BY date DESC, id DESC',
    )
    .all(appId)
  const meetings = new Map<number, Meeting>()
  for (const row of rows) {
    meetings.set(row.id, { ...row, interviewers: [], skill_gaps: [] })
  }
  if (!meetings.size) return []

  const interviewers = db
    .prepare<[number], { meeting_id: number; name: string }>(
      `SELECT i.meeting_id, i.name FROM interviewers i
     JOIN meetings m ON m.id = i.meeting_id WHERE m.application_id = ? ORDER BY i.id`,
    )
    .all(appId)
  for (const { meeting_id, name } of interviewers) {
    meetings.get(meeting_id)!.interviewers.push(name)
  }

  const gaps = db
    .prepare<[number], SkillGap & { meeting_id: number }>(
      `SELECT g.meeting_id, g.id, g.name, g.note FROM skill_gaps g
     JOIN meetings m ON m.id = g.meeting_id WHERE m.application_id = ? ORDER BY g.id`,
    )
    .all(appId)
  for (const { meeting_id, ...gap } of gaps) {
    meetings.get(meeting_id)!.skill_gaps.push(gap)
  }
  return [...meetings.values()]
}
