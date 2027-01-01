import { createHash, randomUUID } from 'crypto'
import { mkdirSync, unlinkSync, writeFileSync } from 'fs'
import path from 'path'

export interface StoredFile {
  storedId: string
  originalName: string
  mimeType: string
  size: number
  sha256: string
}

export interface FileLike {
  name: string
  type: string
  arrayBuffer(): Promise<ArrayBuffer>
}

/** Carries a message that is safe to show to the user (no local paths). */
export class StoredFileDeleteError extends Error {
  constructor(codes: string[]) {
    super(
      `Could not delete stored files (${[...new Set(codes)].join(', ')}). The application was not deleted.`,
    )
    this.name = 'StoredFileDeleteError'
  }
}

export function uploadsDir(dataDir: string): string {
  return path.join(dataDir, 'uploads')
}

/** Attempts every unlink and returns the error codes for files that could not be removed. */
function unlinkStoredFiles(dataDir: string, storedIds: string[]): string[] {
  const dir = uploadsDir(dataDir)
  const failures: string[] = []
  for (const id of storedIds) {
    try {
      unlinkSync(path.join(dir, id))
    } catch (error) {
      // A missing file is already gone; report every other failure.
      const code = (error as NodeJS.ErrnoException).code
      if (code !== 'ENOENT') failures.push(typeof code === 'string' ? code : 'UNKNOWN')
    }
  }
  return failures
}

/** Best-effort rollback for a failed save: never replaces the original error. */
export function cleanupStoredFiles(dataDir: string, storedIds: string[]): void {
  // Ignore cleanup failures deliberately: the original save error matters more.
  unlinkStoredFiles(dataDir, storedIds)
}

/** Strict removal for deleting an application: throws unless every stored file is gone. */
export function deleteStoredFiles(dataDir: string, storedIds: string[]): void {
  const failures = unlinkStoredFiles(dataDir, storedIds)
  if (failures.length > 0) throw new StoredFileDeleteError(failures)
}

export async function copyFilesToStorage(
  dataDir: string,
  files: FileLike[],
): Promise<StoredFile[]> {
  const dir = uploadsDir(dataDir)
  mkdirSync(dir, { recursive: true })

  const results: StoredFile[] = []
  const storedIds: string[] = []

  for (const file of files) {
    const storedId = randomUUID()
    // Recorded before the write so a partly written file is deleted too.
    storedIds.push(storedId)

    try {
      const buf = Buffer.from(await file.arrayBuffer())
      writeFileSync(path.join(dir, storedId), buf)

      results.push({
        storedId,
        originalName: file.name,
        mimeType: file.type || 'application/octet-stream',
        size: buf.length,
        sha256: createHash('sha256').update(buf).digest('hex'),
      })
    } catch (err) {
      cleanupStoredFiles(dataDir, storedIds)
      // Show the code (such as ENOSPC), not the message: that contains the full local path.
      const code = (err as NodeJS.ErrnoException)?.code
      const reason = typeof code === 'string' ? ` (${code})` : ''
      throw new Error(`Could not store "${file.name}"${reason}. The application was not saved.`, {
        cause: err,
      })
    }
  }

  return results
}
