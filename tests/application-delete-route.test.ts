import { mkdtempSync, rmSync, unlinkSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { NextRequest } from 'next/server'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { POST } from '@/app/api/applications/[id]/delete/route'
import { saveApplication } from '@/lib/applications'
import { closeDb, getDb } from '@/lib/db'
import type { FileLike } from '@/lib/files'

vi.mock('fs', async (importOriginal) => {
  const fs = await importOriginal<typeof import('fs')>()
  return { ...fs, unlinkSync: vi.fn(fs.unlinkSync) }
})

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

let dataDir: string

beforeEach(() => {
  dataDir = mkdtempSync(join(tmpdir(), 'jobtrail-delete-route-'))
  vi.stubEnv('JOBTRAIL_DATA_DIR', dataDir)
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.mocked(unlinkSync).mockRestore()
  closeDb(dataDir)
  rmSync(dataDir, { recursive: true, force: true })
})

function request(id: string): NextRequest {
  return new NextRequest(`http://localhost/api/applications/${id}/delete`, { method: 'POST' })
}

function post(id: string) {
  return POST(request(id), { params: Promise.resolve({ id }) })
}

it.each(['abc', '0', '-1', '1.5', '99999999999999999999'])(
  'returns 404 for invalid id %s',
  async (id) => {
    expect((await post(id)).status).toBe(404)
  },
)

it('returns 404 for an unknown id', async () => {
  expect((await post('999')).status).toBe(404)
})

it('returns 303 to home and removes the application', async () => {
  const appId = await saveApplication(dataDir, { company_name: 'Route Co', files: [file] })

  const result = await post(String(appId))

  expect(result.status).toBe(303)
  expect(result.headers.get('location')).toBe('http://localhost/')
  expect(getDb(dataDir).prepare('SELECT id FROM applications').all()).toEqual([])
})

it('shows a clear message and stays retryable when a stored file cannot be removed', async () => {
  const appId = await saveApplication(dataDir, { company_name: 'Stuck Co', files: [file] })
  const id = String(appId)
  vi.mocked(unlinkSync).mockImplementationOnce(() => {
    throw Object.assign(new Error(`EACCES: permission denied, unlink '${dataDir}/uploads/x'`), {
      code: 'EACCES',
    })
  })

  const result = await post(id)

  expect(result.status).toBe(303)
  const location = new URL(result.headers.get('location')!)
  expect(location.pathname).toBe(`/applications/${id}`)
  expect(location.searchParams.get('error')).toBe(
    'Could not delete stored files (EACCES). The application was not deleted.',
  )
  expect(location.searchParams.get('error')).not.toContain(dataDir)
  expect(getDb(dataDir).prepare('SELECT id FROM applications').all()).toEqual([{ id: appId }])

  vi.mocked(unlinkSync).mockRestore()
  expect((await post(id)).status).toBe(303)
  expect(getDb(dataDir).prepare('SELECT id FROM applications').all()).toEqual([])
})
