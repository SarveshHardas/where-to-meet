'use client'

import {
  useCallback,
  useEffect,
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
import type { RoomDetails } from '@/lib/rooms/service'
import { LocationSharePanel } from './LocationSharePanel'
import { OptimizationPanel } from './OptimizationPanel'
import type { DraftLocationPin } from './RoomMap'
import { VenueDiscoveryPanel } from './VenueDiscoveryPanel'

function MapSkeleton() {
  return (
    <div className="overflow-hidden rounded-lg border border-border bg-surface">
      <div className="flex items-center justify-between border-b border-border bg-background px-4 py-2.5">
        <div className="h-3.5 w-40 animate-pulse rounded bg-muted" />
        <div className="h-3.5 w-24 animate-pulse rounded bg-muted" />
      </div>
      <div className="h-[340px] w-full animate-pulse bg-muted/60 sm:h-[400px]" />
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
  currentUserId: string
}

type SyncState = 'connecting' | 'live' | 'reconnecting'

export function RoomWaitingClient({
  room: initialRoom,
  initialLocations,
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
    useState<RoomOptimizationResult | null>(null)
  const [optimizationOutdated, setOptimizationOutdated] = useState(false)
  const [isOptimizing, setIsOptimizing] = useState(false)
  const [optimizationError, setOptimizationError] = useState<string | null>(
    null
  )
  const [venueCategory, setVenueCategory] = useState<VenueCategoryGroup>('all')
  const [venuesResult, setVenuesResult] = useState<RoomVenuesResult | null>(null)
  const [venuesOutdated, setVenuesOutdated] = useState(false)
  const [isLoadingVenues, setIsLoadingVenues] = useState(false)
  const [venuesError, setVenuesError] = useState<string | null>(null)
  const [copiedField, setCopiedField] = useState<'pin' | 'link' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  const isClient = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  )

  const refreshRoomState = useCallback(async () => {
    try {
      const res = await fetch(`/api/rooms/${initialRoom.id}`, {
        cache: 'no-store',
      })
      if (res.status === 404 || res.status === 401) {
        router.replace('/dashboard')
        return
      }
      if (!res.ok) return
      const payload = (await res.json()) as { room?: RoomDetails }
      if (payload.room) {
        setRoom(payload.room)
      }
    } catch {
      // Transient error; next reconnect or event will reconcile
    }
  }, [initialRoom.id, router])

  const refreshLocations = useCallback(async () => {
    try {
      const res = await fetch(`/api/rooms/${initialRoom.id}/locations`, {
        cache: 'no-store',
      })
      if (res.status === 404 || res.status === 401) {
        return
      }
      if (!res.ok) return
      const payload = (await res.json()) as {
        locations?: ParticipantLocationInfo[]
      }
      if (payload.locations) {
        setLocations(payload.locations)
        setOptimizationOutdated(true)
        setVenuesOutdated(true)
      }
    } catch {
      // Transient error; next reconnect or event will reconcile
    }
  }, [initialRoom.id])

  useEffect(() => {
    const supabase = createClient()
    let active = true

    const channel = supabase.channel(`room:${initialRoom.id}`, {
      config: {
        presence: {
          key: currentUserId,
        },
      },
    })

    channel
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
            void refreshRoomState()
            void refreshLocations()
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
        () => {
          if (active) void refreshRoomState()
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
          if (active) void refreshLocations()
        }
      )
      .on('presence', { event: 'sync' }, () => {
        if (!active) return
        const state = channel.presenceState()
        setOnlineUserIds(Object.keys(state))
      })
      .subscribe(async (status) => {
        if (!active) return
        if (status === 'SUBSCRIBED') {
          setSyncState('live')
          await channel.track({ userId: currentUserId })
          await Promise.all([refreshRoomState(), refreshLocations()])
        } else if (
          status === 'CHANNEL_ERROR' ||
          status === 'TIMED_OUT' ||
          status === 'CLOSED'
        ) {
          setSyncState('reconnecting')
        }
      })

    return () => {
      active = false
      void supabase.removeChannel(channel)
    }
  }, [currentUserId, initialRoom.id, refreshLocations, refreshRoomState])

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
      await refreshRoomState()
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
    const category = categoryOverride ?? venueCategory
    setVenuesError(null)
    setIsLoadingVenues(true)
    try {
      const res = await fetch(
        `/api/rooms/${room.id}/venues?category=${encodeURIComponent(category)}`,
        { cache: 'no-store' }
      )
      const payload = (await res.json()) as {
        venuesResult?: RoomVenuesResult
        error?: string
      }
      if (!res.ok || !payload.venuesResult) {
        setVenuesError(payload.error ?? 'Could not discover venues.')
        return
      }
      setVenuesResult(payload.venuesResult)
      setVenuesOutdated(false)
    } catch {
      setVenuesError('Network error while discovering venues.')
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
      {/* Status + PIN header */}
      <div className="rounded-lg border border-border bg-background p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-5">
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.18em] text-accent">
              {isActive ? 'Room Workspace' : 'Room Closed'}
            </p>
            <h1 className="mt-1.5 font-heading text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
              {isActive
                ? 'Share locations to coordinate'
                : 'This room is no longer active'}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Hosted by{' '}
              <span className="font-medium text-foreground">
                {hostMember?.fullName ?? 'Host'}
              </span>
              {hostMember?.username ? ` (@${hostMember.username})` : ''}
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="rounded-md border border-border bg-surface px-3 py-2 text-right">
              <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                Sync
              </p>
              <p className="mt-0.5 font-mono text-xs font-medium uppercase text-secondary-accent">
                {syncState === 'live'
                  ? 'Live'
                  : syncState === 'reconnecting'
                    ? 'Reconnecting'
                    : 'Connecting'}
              </p>
            </div>
            <div className="rounded-md border border-border bg-surface px-4 py-2 text-right">
              <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                Status
              </p>
              <p className="mt-0.5 font-mono text-xs font-semibold uppercase text-foreground">
                {room.status}
              </p>
            </div>
          </div>
        </div>

        {/* Invitation Sharing Controls */}
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-md border border-border bg-surface p-4">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                4-Digit Room PIN
              </span>
              <button
                type="button"
                onClick={() => handleCopy('pin')}
                disabled={!isActive}
                className="inline-flex items-center gap-1.5 font-mono text-xs font-medium text-foreground transition-colors hover:text-accent disabled:opacity-40"
              >
                {copiedField === 'pin' ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-secondary-accent" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy PIN
                  </>
                )}
              </button>
            </div>
            <p className="mt-2 font-mono text-3xl font-semibold tracking-[0.3em] text-foreground">
              {room.pin}
            </p>
          </div>

          <div className="flex flex-col justify-between rounded-md border border-border bg-surface p-4">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                Invitation Link
              </span>
              <button
                type="button"
                onClick={() => handleCopy('link')}
                disabled={!isActive}
                className="inline-flex items-center gap-1.5 font-mono text-xs font-medium text-foreground transition-colors hover:text-accent disabled:opacity-40"
              >
                {copiedField === 'link' ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-secondary-accent" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy Link
                  </>
                )}
              </button>
            </div>
            <p className="mt-2 truncate font-mono text-xs text-muted-foreground">
              {invitePath}
            </p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 font-mono text-xs text-muted-foreground">
          <span>
            Participants: {room.members.length} / {room.capacity} · Shared
            locations: {locations.length}
          </span>
          <span>Expires: {expiresFormatted}</span>
        </div>
      </div>

      {/* Shared Interactive Room Map */}
      <RoomMap
        locations={locations}
        currentUserId={currentUserId}
        draftPin={draftPin}
        pickerActive={pickerActive}
        optimization={optimization}
        venues={venuesResult?.venues ?? []}
        onPickCoordinates={handlePickCoordinates}
      />

      {/* Optimization Engine */}
      <OptimizationPanel
        isActive={isActive}
        sharedLocationCount={locations.length}
        optimization={optimization}
        isOutdated={optimizationOutdated}
        isCalculating={isOptimizing}
        error={optimizationError}
        onCalculate={handleCalculateOptimization}
      />

      {/* Venue Discovery */}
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

      {/* Location Sharing Controls (3 Input Methods + Unified Confirmation) */}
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
        onLocationSaved={refreshLocations}
      />

      {/* Members List */}
      <div className="rounded-lg border border-border bg-background p-6 sm:p-8">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <h2 className="font-heading text-lg font-semibold text-foreground">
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
                className="flex flex-wrap items-center justify-between gap-3 py-3.5"
              >
                <div className="flex items-center gap-3">
                  <span
                    aria-label={isOnline ? 'Online' : 'Offline'}
                    title={isOnline ? 'Online' : 'Offline'}
                    className={
                      isOnline
                        ? 'h-2 w-2 rounded-full bg-secondary-accent'
                        : 'h-2 w-2 rounded-full bg-border'
                    }
                  />
                  <div>
                    <p className="text-sm font-medium text-foreground">
                      {member.fullName ?? 'Unnamed user'}
                      {member.userId === currentUserId ? ' (You)' : ''}
                    </p>
                    {member.username && (
                      <p className="font-mono text-xs text-muted-foreground">
                        @{member.username}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span
                    className={
                      hasShared
                        ? 'rounded-sm border border-secondary-accent/40 bg-secondary-accent/10 px-2 py-0.5 font-mono text-[11px] text-secondary-accent'
                        : 'rounded-sm border border-border bg-surface px-2 py-0.5 font-mono text-[11px] text-muted-foreground'
                    }
                  >
                    {hasShared ? 'Location shared' : 'Not shared yet'}
                  </span>
                  <span
                    className={
                      member.role === 'host'
                        ? 'rounded-sm border border-accent/40 bg-accent/10 px-2.5 py-0.5 font-mono text-[11px] uppercase tracking-wider text-accent'
                        : 'rounded-sm border border-border bg-surface px-2.5 py-0.5 font-mono text-[11px] uppercase tracking-wider text-muted-foreground'
                    }
                  >
                    {member.role}
                  </span>
                </div>
              </li>
            )
          })}
        </ul>
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive"
        >
          {error}
        </p>
      )}

      {/* Room Actions */}
      <div className="flex flex-wrap items-center justify-end gap-3">
        {!isHost && (
          <button
            type="button"
            onClick={handleLeave}
            disabled={isPending}
            className="inline-flex items-center gap-2 rounded-md border border-border bg-background px-4 py-2.5 text-sm font-medium text-foreground transition-colors hover:border-destructive hover:text-destructive disabled:opacity-50"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            {isPending ? 'Leaving...' : 'Leave Room'}
          </button>
        )}

        {isHost && isActive && (
          <button
            type="button"
            onClick={handleCloseRoom}
            disabled={isPending}
            className="inline-flex items-center gap-2 rounded-md border border-destructive/50 bg-destructive/10 px-4 py-2.5 text-sm font-medium text-destructive transition-colors hover:bg-destructive hover:text-white disabled:opacity-50"
          >
            <XCircle className="h-4 w-4" aria-hidden="true" />
            {isPending ? 'Closing...' : 'Close Room'}
          </button>
        )}
      </div>
    </div>
  )
}
