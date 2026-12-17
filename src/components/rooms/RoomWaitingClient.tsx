'use client'

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  useTransition,
} from 'react'
import dynamic from 'next/dynamic'
import { useRouter } from 'next/navigation'
import { Check, Copy, LogOut, XCircle } from 'lucide-react'
import { closeRoomAction, leaveRoomAction } from '@/app/actions/rooms'
import { createClient } from '@/lib/client'
import type { RoomOptimizationResult } from '@/lib/locations/optimization/types'
import type { ParticipantLocationInfo } from '@/lib/locations/service'
import type {
  RoomVenuesResult,
  VenueCategoryGroup,
} from '@/lib/locations/venues/types'
import { isClosedRoomForNonHost } from '@/lib/rooms/constants'
import type { RoomDetails } from '@/lib/rooms/service'
import type { RoomSharedState } from '@/lib/rooms/state'
import { LocationSharePanel } from './LocationSharePanel'
import { OptimizationPanel } from './OptimizationPanel'
import type { DraftLocationPin } from './RoomMap'
import {
  VenueDiscoveryPanel,
  type VenueUiError,
  type VenueUiErrorCode,
} from './VenueDiscoveryPanel'

function MapSkeleton() {
  return (
    <div className="overflow-hidden rounded-lg border border-border bg-surface">
      <div className="flex items-center justify-between border-b border-border bg-background px-4 py-2.5">
        <div className="h-3.5 w-40 animate-pulse rounded bg-muted" />
        <div className="h-3.5 w-24 animate-pulse rounded bg-muted" />
      </div>
      <div className="h-[360px] w-full animate-pulse bg-muted/60 sm:h-[440px] lg:h-[560px]" />
    </div>
  )
}

const RoomMap = dynamic(
  () => import('./RoomMap').then((mod) => mod.RoomMap),
  { ssr: false, loading: () => <MapSkeleton /> }
)

interface RoomWaitingClientProps {
  room: RoomDetails
  initialLocations: ParticipantLocationInfo[]
  initialRoomState: RoomSharedState
  currentUserId: string
}

type SyncState = 'connecting' | 'live' | 'reconnecting'

function mapVenueHttpError(
  status: number,
  apiErrorCode?: string,
  apiMessage?: string
): VenueUiError {
  if (status === 401) {
    return {
      code: 'unauthorized',
      message: apiMessage ?? 'Please sign in again to discover venues.',
      retryable: false,
    }
  }
  if (status === 429 || apiErrorCode === 'rate_limited') {
    return {
      code: 'rate_limited',
      message:
        apiMessage ??
        'Too many venue requests. Wait a moment before trying again.',
      retryable: true,
    }
  }
  if (status === 504 || apiErrorCode === 'provider_timeout') {
    return {
      code: 'provider_timeout',
      message:
        apiMessage ??
        'The venue provider took too long to respond. Try again shortly.',
      retryable: true,
    }
  }
  if (status === 400 || status === 404 || apiErrorCode === 'invalid_request') {
    return {
      code: 'invalid_request',
      message:
        apiMessage ??
        'Ensure the room is active and at least 2 locations are shared.',
      retryable: false,
    }
  }
  if (status === 502 || status === 503 || apiErrorCode === 'provider_unavailable') {
    return {
      code: 'provider_unavailable',
      message:
        apiMessage ??
        'The venue service is temporarily unavailable. Try again shortly.',
      retryable: true,
    }
  }
  return {
    code: 'unexpected_error',
    message: apiMessage ?? 'Unexpected error while searching for venues.',
    retryable: true,
  }
}

export function RoomWaitingClient({
  room: initialRoom,
  initialLocations,
  initialRoomState,
  currentUserId,
}: RoomWaitingClientProps) {
  const router = useRouter()
  const [room, setRoom] = useState<RoomDetails>(initialRoom)
  const [locations, setLocations] =
    useState<ParticipantLocationInfo[]>(initialLocations)
  const [onlineUserIds, setOnlineUserIds] = useState<string[]>([])
  const [syncState, setSyncState] = useState<SyncState>('connecting')
  const [draftPin, setDraftPin] = useState<DraftLocationPin | null>(null)
  const [pickerActive, setPickerActive] = useState(false)

  const [optimization, setOptimization] =
    useState<RoomOptimizationResult | null>(initialRoomState.optimization)
  const [optimizationOutdated, setOptimizationOutdated] = useState(
    initialRoomState.optimizationStatus === 'stale'
  )
  const [isOptimizing, setIsOptimizing] = useState(false)
  const [optimizationError, setOptimizationError] = useState<string | null>(
    null
  )

  const [venueCategory, setVenueCategory] = useState<VenueCategoryGroup>(
    initialRoomState.venueCategory
  )
  const [venuesResult, setVenuesResult] = useState<RoomVenuesResult | null>(
    initialRoomState.venuesResult
  )
  const [venuesOutdated, setVenuesOutdated] = useState(
    initialRoomState.venuesResult !== null &&
      initialRoomState.venuesRevision !== initialRoomState.locationRevision
  )
  const [isLoadingVenues, setIsLoadingVenues] = useState(false)
  const [venuesError, setVenuesError] = useState<VenueUiError | null>(null)
  const venueAbortRef = useRef<AbortController | null>(null)
  const syncSeqRef = useRef(0)

  const [copiedField, setCopiedField] = useState<'pin' | 'link' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  const isClient = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  )

  const applySharedRoomState = useCallback((state: RoomSharedState) => {
    setOptimization(state.optimization)
    setOptimizationOutdated(state.optimizationStatus === 'stale')
    setVenueCategory(state.venueCategory)
    setVenuesResult(state.venuesResult)
    setVenuesOutdated(
      state.venuesResult !== null &&
        state.venuesRevision !== state.locationRevision
    )
  }, [])

  const refreshFullRoomState = useCallback(async () => {
    const seq = ++syncSeqRef.current
    try {
      const res = await fetch(`/api/rooms/${initialRoom.id}/state`, {
        cache: 'no-store',
      })
      if (seq !== syncSeqRef.current) return
      if (res.status === 404 || res.status === 401) {
        router.replace('/dashboard')
        return
      }
      if (!res.ok) return
      const payload = (await res.json()) as {
        room?: RoomDetails
        locations?: ParticipantLocationInfo[]
        roomState?: RoomSharedState
      }
      if (seq !== syncSeqRef.current) return
      if (payload.room) {
        if (isClosedRoomForNonHost(payload.room)) {
          venueAbortRef.current?.abort()
          router.replace('/dashboard')
          return
        }
        setRoom(payload.room)
      }
      if (payload.locations) {
        setLocations(payload.locations)
      }
      if (payload.roomState) {
        applySharedRoomState(payload.roomState)
      }
    } catch {
      // Transient error; next reconnect or event will reconcile
    }
  }, [applySharedRoomState, initialRoom.id, router])

  useEffect(() => {
    if (isClosedRoomForNonHost(room)) {
      venueAbortRef.current?.abort()
      router.replace('/dashboard')
      return
    }
    if (room.viewerRole === 'host') return

    const msUntilExpiry = new Date(room.expiresAt).getTime() - Date.now()
    const MAX_TIMEOUT_MS = 2_147_483_647
    if (msUntilExpiry <= 0 || msUntilExpiry > MAX_TIMEOUT_MS) return

    const timer = window.setTimeout(() => {
      venueAbortRef.current?.abort()
      router.replace('/dashboard')
    }, msUntilExpiry)

    return () => {
      window.clearTimeout(timer)
    }
  }, [room, router])

  useEffect(() => {
    const supabase = createClient()
    let active = true
    let hasSubscribedOnce = false
    let channel: ReturnType<typeof supabase.channel> | null = null

    async function connectRealtime() {
      const {
        data: { session },
      } = await supabase.auth.getSession()
      if (!active) return

      if (session?.access_token) {
        await supabase.realtime.setAuth(session.access_token)
      }
      if (!active) return

      const roomChannel = supabase.channel(`room:${initialRoom.id}`, {
        config: {
          presence: {
            key: currentUserId,
          },
        },
      })
      channel = roomChannel

      roomChannel
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'room_members',
            filter: `room_id=eq.${initialRoom.id}`,
          },
          () => {
            if (active) {
              void refreshFullRoomState()
            }
          }
        )
        .on(
          'postgres_changes',
          {
            event: 'UPDATE',
            schema: 'public',
            table: 'rooms',
            filter: `id=eq.${initialRoom.id}`,
          },
          (payload) => {
            if (!active) return
            const nextStatus = (payload.new as { status?: string } | undefined)
              ?.status
            if (
              initialRoom.viewerRole !== 'host' &&
              (nextStatus === 'expired' || nextStatus === 'completed')
            ) {
              active = false
              venueAbortRef.current?.abort()
              void supabase.removeChannel(roomChannel)
              router.replace('/dashboard')
              return
            }
            void refreshFullRoomState()
          }
        )
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'participant_locations',
            filter: `room_id=eq.${initialRoom.id}`,
          },
          () => {
            if (active) void refreshFullRoomState()
          }
        )
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'room_states',
            filter: `room_id=eq.${initialRoom.id}`,
          },
          () => {
            if (active) void refreshFullRoomState()
          }
        )
        .on('presence', { event: 'sync' }, () => {
          if (!active) return
          const state = roomChannel.presenceState()
          setOnlineUserIds(Object.keys(state))
        })
        .subscribe(async (status) => {
          if (!active) return
          if (status === 'SUBSCRIBED') {
            setSyncState('live')
            await roomChannel.track({ userId: currentUserId })
            // Initial mount already has fresh SSR props; only re-fetch on reconnect
            if (hasSubscribedOnce) {
              await refreshFullRoomState()
            } else {
              hasSubscribedOnce = true
            }
          } else if (
            status === 'CHANNEL_ERROR' ||
            status === 'TIMED_OUT' ||
            status === 'CLOSED'
          ) {
            setSyncState('reconnecting')
          }
        })
    }

    void connectRealtime()

    return () => {
      active = false
      venueAbortRef.current?.abort()
      if (channel) {
        void supabase.removeChannel(channel)
      }
    }
  }, [
    currentUserId,
    initialRoom.id,
    initialRoom.viewerRole,
    refreshFullRoomState,
    router,
  ])

  const invitePath = `/rooms/invite?token=${encodeURIComponent(room.inviteToken)}`
  const isHost = room.viewerRole === 'host'
  const isActive = room.status === 'waiting' || room.status === 'searching'
  const hostMember = room.members.find((m) => m.role === 'host')

  const sharedUserIds = new Set(locations.map((loc) => loc.userId))
  const hasSharedOwnLocation = sharedUserIds.has(currentUserId)

  async function handleCopy(field: 'pin' | 'link') {
    const value =
      field === 'pin' ? room.pin : `${window.location.origin}${invitePath}`
    try {
      await navigator.clipboard.writeText(value)
      setCopiedField(field)
      window.setTimeout(() => setCopiedField(null), 2000)
    } catch {
      setError('Could not copy to clipboard.')
    }
  }

  function handleLeave() {
    setError(null)
    startTransition(async () => {
      const res = await leaveRoomAction(room.id)
      if (res && !res.ok) {
        setError(res.error)
      }
    })
  }

  function handleCloseRoom() {
    setError(null)
    startTransition(async () => {
      const res = await closeRoomAction(room.id)
      if (!res.ok) {
        setError(res.error)
        return
      }
      await refreshFullRoomState()
      router.refresh()
    })
  }

  async function handleCalculateOptimization() {
    setOptimizationError(null)
    setIsOptimizing(true)
    try {
      const res = await fetch(`/api/rooms/${room.id}/optimization`, {
        cache: 'no-store',
      })
      const payload = (await res.json()) as {
        optimization?: RoomOptimizationResult
        error?: string
      }
      if (!res.ok || !payload.optimization) {
        setOptimizationError(
          payload.error ?? 'Could not calculate meeting points.'
        )
        return
      }
      setOptimization(payload.optimization)
      setOptimizationOutdated(false)
      setVenuesOutdated(true)
    } catch {
      setOptimizationError('Network error while calculating meeting points.')
    } finally {
      setIsOptimizing(false)
    }
  }

  async function handleDiscoverVenues(categoryOverride?: VenueCategoryGroup) {
    if (isLoadingVenues) return
    const category = categoryOverride ?? venueCategory

    venueAbortRef.current?.abort()
    const controller = new AbortController()
    venueAbortRef.current = controller

    setVenuesError(null)
    setIsLoadingVenues(true)

    try {
      const res = await fetch(
        `/api/rooms/${room.id}/venues?category=${encodeURIComponent(category)}`,
        { cache: 'no-store', signal: controller.signal }
      )
      const payload = (await res.json().catch(() => ({}))) as {
        venuesResult?: RoomVenuesResult
        error?: string
        errorCode?: VenueUiErrorCode
      }
      if (!res.ok || !payload.venuesResult) {
        setVenuesError(
          mapVenueHttpError(res.status, payload.errorCode, payload.error)
        )
        return
      }
      setVenuesResult(payload.venuesResult)
      setVenuesOutdated(false)
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setVenuesError({
          code: 'unexpected_error',
          message: 'Network error while discovering venues. Please retry.',
          retryable: true,
        })
      }
    } finally {
      setIsLoadingVenues(false)
    }
  }

  function handlePickCoordinates(lat: number, lng: number) {
    setPickerActive(false)
    setDraftPin((prev) => ({
      latitude: lat,
      longitude: lng,
      source: prev ? prev.source : 'map_selection',
      label: prev?.source === 'address_search' ? prev.label : null,
      accuracyMeters: null,
    }))
  }

  const expiresFormatted = isClient
    ? new Date(room.expiresAt).toLocaleString(undefined, {
        dateStyle: 'medium',
        timeStyle: 'short',
      })
    : `${new Date(room.expiresAt).toISOString().slice(0, 16).replace('T', ' ')} UTC`

  return (
    <div className="space-y-6">
      {/* Compact Room Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-border bg-background px-5 py-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-accent">
              {isActive ? 'Active Room' : 'Room Closed'}
            </span>
            <span className="font-mono text-[11px] text-muted-foreground">
              · {room.members.length}/{room.capacity} joined · {locations.length}{' '}
              shared
            </span>
            <span className="font-mono text-[11px] text-secondary-accent">
              ·{' '}
              {syncState === 'live'
                ? 'Live'
                : syncState === 'reconnecting'
                  ? 'Reconnecting'
                  : 'Connecting'}
            </span>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Host:{' '}
            <span className="font-medium text-foreground">
              {hostMember?.fullName ?? 'Host'}
            </span>
            {hostMember?.username ? ` (@${hostMember.username})` : ''} · Expires{' '}
            {expiresFormatted}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 rounded-md border border-border bg-surface px-3 py-1.5">
            <span className="font-mono text-[11px] uppercase text-muted-foreground">
              PIN
            </span>
            <span className="font-mono text-sm font-semibold tracking-widest text-foreground">
              {room.pin}
            </span>
            <button
              type="button"
              onClick={() => handleCopy('pin')}
              disabled={!isActive}
              aria-label="Copy room PIN"
              className="text-muted-foreground transition-colors hover:text-accent disabled:opacity-40"
            >
              {copiedField === 'pin' ? (
                <Check className="h-3.5 w-3.5 text-secondary-accent" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={() => handleCopy('link')}
            disabled={!isActive}
            className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-3 py-1.5 font-mono text-xs font-medium text-foreground transition-colors hover:border-foreground/40 disabled:opacity-40"
          >
            {copiedField === 'link' ? (
              <>
                <Check className="h-3.5 w-3.5 text-secondary-accent" />
                Copied Link
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy Invite
              </>
            )}
          </button>

          {!isHost && (
            <button
              type="button"
              onClick={handleLeave}
              disabled={isPending}
              className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-destructive hover:text-destructive disabled:opacity-50"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              Leave
            </button>
          )}

          {isHost && isActive && (
            <button
              type="button"
              onClick={handleCloseRoom}
              disabled={isPending}
              className="inline-flex items-center gap-1.5 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-1.5 text-xs font-medium text-destructive transition-colors hover:bg-destructive hover:text-white disabled:opacity-50"
            >
              <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
              Close Room
            </button>
          )}
        </div>
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive"
        >
          {error}
        </p>
      )}

      {/* Map-First Horizontally Balanced Workspace */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* Dominant Map Area (~62-66% on desktop) */}
        <div className="lg:sticky lg:top-20 lg:col-span-7 xl:col-span-8">
          <RoomMap
            locations={locations}
            currentUserId={currentUserId}
            draftPin={draftPin}
            pickerActive={pickerActive}
            optimization={optimization}
            venues={venuesResult?.venues ?? []}
            heightClassName="h-[360px] sm:h-[440px] lg:h-[580px]"
            onPickCoordinates={handlePickCoordinates}
          />
        </div>

        {/* Right-Side Control Panel (~34-38% on desktop) */}
        <div className="space-y-5 lg:col-span-5 xl:col-span-4">
          <LocationSharePanel
            roomId={room.id}
            isActive={isActive}
            hasSharedLocation={hasSharedOwnLocation}
            draftPin={draftPin}
            pickerActive={pickerActive}
            onStartMapPicker={() => {
              setDraftPin(null)
              setPickerActive((prev) => !prev)
            }}
            onSelectDraft={(draft) => {
              setPickerActive(false)
              setDraftPin(draft)
            }}
            onLocationSaved={refreshFullRoomState}
          />

          <OptimizationPanel
            isActive={isActive}
            sharedLocationCount={locations.length}
            optimization={optimization}
            isOutdated={optimizationOutdated}
            isCalculating={isOptimizing}
            error={optimizationError}
            onCalculate={handleCalculateOptimization}
          />

          {/* Compact Participants Panel */}
          <div className="rounded-lg border border-border bg-background p-5">
            <div className="flex items-center justify-between border-b border-border pb-2.5">
              <h2 className="font-heading text-base font-semibold text-foreground">
                Participants
              </h2>
              <span className="font-mono text-xs text-muted-foreground">
                {room.members.length} joined
              </span>
            </div>

            <ul className="divide-y divide-border">
              {room.members.map((member) => {
                const isOnline =
                  member.userId === currentUserId ||
                  onlineUserIds.includes(member.userId)
                const hasShared = sharedUserIds.has(member.userId)
                return (
                  <li
                    key={member.userId}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        aria-label={isOnline ? 'Online' : 'Offline'}
                        title={isOnline ? 'Online' : 'Offline'}
                        className={
                          isOnline
                            ? 'h-2 w-2 shrink-0 rounded-full bg-secondary-accent'
                            : 'h-2 w-2 shrink-0 rounded-full bg-border'
                        }
                      />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-foreground">
                          {member.fullName ?? 'Unnamed user'}
                          {member.userId === currentUserId ? ' (You)' : ''}
                        </p>
                        {member.username && (
                          <p className="truncate font-mono text-[11px] text-muted-foreground">
                            @{member.username}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span
                        className={
                          hasShared
                            ? 'rounded-sm border border-secondary-accent/40 bg-secondary-accent/10 px-1.5 py-0.5 font-mono text-[10px] text-secondary-accent'
                            : 'rounded-sm border border-border bg-surface px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground'
                        }
                      >
                        {hasShared ? 'Shared' : 'Pending'}
                      </span>
                      {member.role === 'host' && (
                        <span className="rounded-sm border border-accent/40 bg-accent/10 px-1.5 py-0.5 font-mono text-[10px] uppercase text-accent">
                          Host
                        </span>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          </div>
        </div>
      </div>

      {/* Full-width Venue Discovery Grid */}
      <VenueDiscoveryPanel
        isActive={isActive}
        hasOptimization={Boolean(optimization) && !optimizationOutdated}
        selectedCategory={venueCategory}
        venuesResult={venuesResult}
        isOutdated={venuesOutdated}
        isLoading={isLoadingVenues}
        error={venuesError}
        onSelectCategory={(group) => {
          setVenueCategory(group)
          if (optimization && !optimizationOutdated) {
            void handleDiscoverVenues(group)
          }
        }}
        onDiscover={handleDiscoverVenues}
      />
    </div>
  )
}
