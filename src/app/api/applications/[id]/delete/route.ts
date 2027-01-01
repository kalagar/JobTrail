import { deleteApplication } from '@/lib/applications'
import { getDataDir } from '@/lib/data-dir'
import { StoredFileDeleteError } from '@/lib/files'
import { type NextRequest } from 'next/server'

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))) {
    return new Response('Application not found', { status: 404 })
  }

  try {
    if (!deleteApplication(getDataDir(), Number(id))) {
      return new Response('Application not found', { status: 404 })
    }
  } catch (err) {
    const url = new URL(`/applications/${id}`, request.url)
    url.searchParams.set(
      'error',
      err instanceof StoredFileDeleteError
        ? err.message
        : 'Could not delete this application. Please try again.',
    )
    return Response.redirect(url.toString(), 303)
  }

  return Response.redirect(new URL('/', request.url), 303)
}
