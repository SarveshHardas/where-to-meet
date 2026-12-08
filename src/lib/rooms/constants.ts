export const ROOM_CAPACITY = 8
export const ROOM_TTL_HOURS = 4
export const PIN_GENERATION_MAX_ATTEMPTS = 5

/**
 * Returns true when a non-host viewer must be redirected away from a closed or expired room.
 */
export function isClosedRoomForNonHost(
  room: {
    viewerRole: 'host' | 'member'
    status: string
    expiresAt: string
  },
  nowMs: number = Date.now()
): boolean {
  if (room.viewerRole === 'host') return false
  if (room.status === 'expired' || room.status === 'completed') return true
  const expiresMs = new Date(room.expiresAt).getTime()
  return Number.isFinite(expiresMs) && expiresMs <= nowMs
}
