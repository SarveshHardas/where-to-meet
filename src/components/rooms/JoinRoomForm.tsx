'use client'

import { useState, useTransition } from 'react'
import { joinRoomByPinAction } from '@/app/actions/rooms'

export function JoinRoomForm() {
  const [pin, setPin] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(null)

    startTransition(async () => {
      const res = await joinRoomByPinAction(pin)
      if (res && !res.ok) {
        setError(res.error)
      }
    })
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-5 rounded-lg border border-border bg-background p-6 sm:p-8"
    >
      <div>
        <label
          htmlFor="room-pin"
          className="block font-mono text-xs uppercase tracking-wider text-muted-foreground"
        >
          4-digit room PIN
        </label>
        <input
          id="room-pin"
          name="pin"
          type="text"
          inputMode="numeric"
          pattern="\d{4}"
          maxLength={4}
          required
          autoFocus
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
          placeholder="0000"
          className="mt-2 w-full rounded-md border border-border bg-surface px-3.5 py-3 text-center font-mono text-2xl tracking-[0.5em] text-foreground outline-none transition-colors placeholder:text-muted-foreground/50 focus:border-accent"
        />
        <p className="mt-2 text-xs text-muted-foreground">
          Enter the 4-digit PIN shared by the room host. Leading zeros are
          supported.
        </p>
      </div>

      {error && (
        <p
          role="alert"
          className="border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive"
        >
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={isPending || pin.length !== 4}
        className="w-full rounded-md bg-primary px-4 py-3 text-sm font-medium text-primary-foreground transition-colors hover:bg-accent hover:text-accent-foreground disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isPending ? 'Joining room...' : 'Join Room'}
      </button>
    </form>
  )
}
