import { tmpdir } from 'node:os'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { NextRequest } from 'next/server'
import { expect, it, vi } from 'vitest'
import { POST } from '@/app/api/applications/route'
import { getApplication, listApplications } from '@/lib/applications'
import { closeDb } from '@/lib/db'

it.each([
  [{ salary_min: '60k', salary_max: '80k', currency: 'EUR' }, '60k–80k EUR'],
  [{ salary_min: '60k' }, 'From 60k'],
  [{ salary_max: '80k' }, 'Up to 80k'],
  [{ salary_range: 'Negotiable' }, 'Negotiable'],
  [{}, null],
] as const)('saves salary fields %j in the existing range', async (fields, expected) => {
  const dir = mkdtempSync(join(tmpdir(), 'jobtrail-form-'))
  vi.stubEnv('JOBTRAIL_DATA_DIR', dir)
  try {
    const body = new FormData()
    body.set('company_name', 'Beta Ltd')
    for (const [key, value] of Object.entries(fields)) body.set(key, value)
    const result = await POST(
      new NextRequest('http://localhost/api/applications', { method: 'POST', body }),
    )
    expect(result.headers.get('location')).toBe('http://localhost/applications/1')
    expect(getApplication(dir, 1)?.salary_range).toBe(expected)
  } finally {
    vi.unstubAllEnvs()
    closeDb(dir)
    rmSync(dir, { recursive: true, force: true })
  }
})
it('saves an application with two files of different types', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'jobtrail-form-'))
  vi.stubEnv('JOBTRAIL_DATA_DIR', dir)
  try {
    const body = new FormData()
    body.set('company_name', 'Example Co')
    body.append('documents', new File(['fake resume'], 'resume.pdf', { type: 'application/pdf' }))
    body.append('documents', new File(['fake work'], 'work.zip', { type: 'application/zip' }))

    const result = await POST(
      new NextRequest('http://localhost/api/applications', { method: 'POST', body }),
    )

    expect(result.status).toBe(303)
    expect(result.headers.get('location')).toBe('http://localhost/applications/1')
    const saved = getApplication(dir, 1)
    const fileNames = saved?.documents.map((d) => d.original_name).sort()
    expect(saved?.company.name).toBe('Example Co')
    expect(saved?.posting_url).toBeNull()
    expect(fileNames).toEqual(['resume.pdf', 'work.zip'])
  } finally {
    vi.unstubAllEnvs()
    closeDb(dir)
    rmSync(dir, { recursive: true, force: true })
  }
})

it('saves nothing when the company name is missing', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'jobtrail-form-'))
  vi.stubEnv('JOBTRAIL_DATA_DIR', dir)
  try {
    const body = new FormData()
    body.append('documents', new File(['fake resume'], 'resume.pdf', { type: 'application/pdf' }))

    const result = await POST(
      new NextRequest('http://localhost/api/applications', { method: 'POST', body }),
    )

    expect(result.status).toBe(303)
    const location = new URL(result.headers.get('location')!)
    expect(location.pathname).toBe('/applications/new')
    expect(location.searchParams.get('error')).toBe('Company name is required')
    expect(listApplications(dir)).toEqual([])
  } finally {
    vi.unstubAllEnvs()
    closeDb(dir)
    rmSync(dir, { recursive: true, force: true })
  }
})
