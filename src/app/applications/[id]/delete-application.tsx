'use client'

import { useEffect, useRef, useState } from 'react'

export function DeleteApplication({ id }: { id: number }) {
  const [isOpen, setIsOpen] = useState(false)
  const cancelRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!isOpen) return

    cancelRef.current?.focus()
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setIsOpen(false)
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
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
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-application-title"
            aria-describedby="delete-application-description"
            className="w-full max-w-97.5 rounded-lg border border-stone-200 bg-white p-6 shadow-xl"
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
                  Its documents, meetings, notes and status history go with it. The company record
                  is kept. This can’t be undone.
                </p>
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-3">
              <button
                ref={cancelRef}
                type="button"
                onClick={() => setIsOpen(false)}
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
          </section>
        </div>
      )}
    </>
  )
}
