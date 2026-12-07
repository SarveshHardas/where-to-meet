'use client'

import { useState, useTransition } from 'react'
import { ArrowRight } from 'lucide-react'
import { createRoomAction } from '@/app/actions/rooms'

interface CreateRoomFormProps {
  capacity: number
  ttlHours: number
}

export function CreateRoomForm({ capacity, ttlHours }: CreateRoomFormProps) {
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function handleCreate() {
    setError(null)
    startTransition(async () => {
      const res = await createRoomAction()
      if (res && !res.ok) {
        setError(res.error)
      }
    })
  }

  return (
    <div className="space-y-5 rounded-lg border border-border bg-background p-6 sm:p-8">
      <div className="grid grid-cols-2 gap-4 border-b border-border pb-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
            Capacity
          </p>
          <p className="mt-1 font-mono text-sm font-medium text-foreground">
            Up to {capacity} people
          </p>
        </div>
        <div>
          <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
            Expiration
          </p>
          <p className="mt-1 font-mono text-sm font-medium text-foreground">
            {ttlHours} hours
          </p>
        </div>
      </div>

      <p className="text-sm leading-relaxed text-muted-foreground">
        Creating a room generates a unique 4-digit PIN and a private invitation
        link you can share with friends.
      </p>

      {error && (
        <p
          role="alert"
          className="border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive"
        >
          {error}
        </p>
      )}

      <button
        type="button"
        onClick={handleCreate}
        disabled={isPending}
        className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-primary px-4 py-3 text-sm font-medium text-primary-foreground transition-colors hover:bg-accent hover:text-accent-foreground disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isPending ? 'Creating room...' : 'Create Meeting Room'}
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  )
}
