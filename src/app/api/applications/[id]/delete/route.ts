import { deleteApplication } from '@/lib/applications'
import { getDataDir } from '@/lib/data-dir'
import { type NextRequest } from 'next/server'

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))) {
    return new Response('Application not found', { status: 404 })
  }

  const deleted = deleteApplication(getDataDir(), Number(id))
  if (!deleted) return new Response('Application not found', { status: 404 })

  return Response.redirect(new URL('/', request.url), 303)
}
  