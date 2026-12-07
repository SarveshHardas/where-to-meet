'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { getSessionUser, isProfileComplete } from '@/lib/auth'
import { consumeRateLimit, getClientIp } from '@/lib/rate-limit'
import {
  closeRoomForHost,
  createRoomForUser,
  joinRoomByPin,
  leaveRoomForUser,
} from '@/lib/rooms/service'

const CREATE_ROOM_LIMIT = 10
const PIN_JOIN_USER_LIMIT = 12
const PIN_JOIN_IP_LIMIT = 30
const WINDOW_SEC = 900 // 15 minutes

export async function createRoomAction() {
  const user = await getSessionUser()
  if (!user) redirect('/login?next=/rooms/create')
  if (!isProfileComplete(user)) redirect('/onboarding')

  try {
    const rate = await consumeRateLimit({
      key: `room_create:user:${user.id}`,
      limit: CREATE_ROOM_LIMIT,
      windowSeconds: WINDOW_SEC,
    })
    if (!rate.allowed) {
      const mins = Math.ceil(rate.retryAfterSeconds / 60)
      return {
        ok: false as const,
        error: `Too many rooms created recently. Try again in ${mins} minute${mins === 1 ? '' : 's'}.`,
      }
    }
  } catch {
    return {
      ok: false as const,
      error: 'Rate limiting is temporarily unavailable. Please try again shortly.',
    }
  }

  const result = await createRoomForUser(user.id)
  if (!result.ok) {
    return { ok: false as const, error: result.error }
  }

  redirect(`/rooms/${result.roomId}`)
}

export async function joinRoomByPinAction(pinInput: string) {
  const user = await getSessionUser()
  if (!user) redirect('/login?next=/rooms/join')
  if (!isProfileComplete(user)) redirect('/onboarding')

  try {
    const ip = await getClientIp()

    const ipRate = await consumeRateLimit({
      key: `room_join_pin:ip:${ip}`,
      limit: PIN_JOIN_IP_LIMIT,
      windowSeconds: WINDOW_SEC,
    })
    if (!ipRate.allowed) {
      const mins = Math.ceil(ipRate.retryAfterSeconds / 60)
      return {
        ok: false as const,
        error: `Too many join attempts from this network. Try again in ${mins} minute${mins === 1 ? '' : 's'}.`,
      }
    }

    const userRate = await consumeRateLimit({
      key: `room_join_pin:user:${user.id}`,
      limit: PIN_JOIN_USER_LIMIT,
      windowSeconds: WINDOW_SEC,
    })
    if (!userRate.allowed) {
      const mins = Math.ceil(userRate.retryAfterSeconds / 60)
      return {
        ok: false as const,
        error: `Too many PIN attempts. Try again in ${mins} minute${mins === 1 ? '' : 's'}.`,
      }
    }
  } catch {
    return {
      ok: false as const,
      error: 'Rate limiting is temporarily unavailable. Please try again shortly.',
    }
  }

  const result = await joinRoomByPin(user.id, pinInput)
  if (!result.ok) {
    if (result.existingRoomId) {
      redirect(`/rooms/${result.existingRoomId}`)
    }
    return { ok: false as const, error: result.error }
  }

  revalidatePath(`/rooms/${result.roomId}`)
  redirect(`/rooms/${result.roomId}`)
}

export async function leaveRoomAction(roomId: string) {
  const user = await getSessionUser()
  if (!user) redirect('/login')

  const result = await leaveRoomForUser(roomId, user.id)
  if (!result.ok) {
    return { ok: false as const, error: result.error }
  }

  revalidatePath(`/rooms/${roomId}`)
  redirect('/rooms/join')
}

export async function closeRoomAction(roomId: string) {
  const user = await getSessionUser()
  if (!user) redirect('/login')

  const result = await closeRoomForHost(roomId, user.id)
  if (!result.ok) {
    return { ok: false as const, error: result.error }
  }

  revalidatePath(`/rooms/${roomId}`)
  return { ok: true as const }
}
