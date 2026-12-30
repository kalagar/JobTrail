'use client'

import { useEffect, useRef, useState } from 'react'

export function DeleteApplication({ id }: { id: number }) {
  const [isOpen, setIsOpen] = useState(false)
  const dialogRef = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    if (isOpen && !dialog.open) dialog.showModal()
    if (!isOpen && dialog.open) dialog.close()
  }, [isOpen])

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="rounded-md border border-red-300 px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
      >
        Delete application
      </button>
      <dialog
        ref={dialogRef}
        onClose={() => setIsOpen(false)}
        aria-labelledby="delete-application-title"
        aria-describedby="delete-application-description"
        className="m-auto w-[calc(100%-2rem)] max-w-97.5 rounded-lg border border-stone-200 bg-white p-6 text-left shadow-xl backdrop:bg-black/40"
      >
        <div className="flex items-start gap-3">
          <span aria-hidden="true" className="text-xl leading-6 text-amber-600">
            ⚠
          </span>
          <div>
            <h2 id="delete-application-title" className="text-sm font-semibold text-stone-900">
              Delete this application?
            </h2>
            <p
              id="delete-application-description"
              className="mt-2 text-xs leading-relaxed text-stone-600"
            >
              Its documents, meetings and notes go with it. This can&apos;t be undone.
            </p>
          </div>
        </div>
        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            autoFocus
            className="rounded-md border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--pine)]"
          >
            Cancel
          </button>
          <form method="POST" action={`/api/applications/${id}/delete`}>
            <button
              type="submit"
              className="rounded-md bg-red-700 px-4 py-2 text-sm font-semibold text-white hover:bg-red-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
            >
              Delete
            </button>
          </form>
        </div>
      </dialog>
    </>
  )
}
