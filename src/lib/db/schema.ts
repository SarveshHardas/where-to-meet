import { sql } from 'drizzle-orm'
import {
  check,
  customType,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core'

const geographyPoint = customType<{ data: string }>({
  dataType() {
    return 'geography(Point, 4326)'
  },
})

export const profiles = pgTable('profiles', {
  id: uuid('id').defaultRandom().primaryKey(),
  phoneNumber: text('phone_number').unique(),
  fullName: text('full_name'),
  username: text('username').unique(),
  email: text('email'),
  avatarUrl: text('avatar_url'),
  createdAt: timestamp('created_at', { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
})

export const roomStatusEnum = pgEnum('room_status', [
  'waiting',
  'searching',
  'completed',
  'expired',
])

export const roomMemberRoleEnum = pgEnum('room_member_role', ['host', 'member'])

export const rooms = pgTable(
  'rooms',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    hostId: uuid('host_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    pin: varchar('pin', { length: 4 }).notNull(),
    inviteToken: text('invite_token').notNull().unique(),
    status: roomStatusEnum('status').notNull().default('waiting'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex('rooms_active_pin_idx')
      .on(table.pin)
      .where(sql`${table.status} IN ('waiting', 'searching')`),
    index('rooms_host_id_idx').on(table.hostId),
    check('rooms_pin_format_chk', sql`${table.pin} ~ '^\\d{4}$'`),
  ]
)

export const roomMembers = pgTable(
  'room_members',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    roomId: uuid('room_id')
      .notNull()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    role: roomMemberRoleEnum('role').notNull().default('member'),
    joinedAt: timestamp('joined_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    unique('room_members_room_user_key').on(table.roomId, table.userId),
    index('room_members_user_id_idx').on(table.userId),
  ]
)

export const locationSourceEnum = pgEnum('location_source', [
  'current_location',
  'map_selection',
  'address_search',
])

export const participantLocations = pgTable(
  'participant_locations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    roomId: uuid('room_id')
      .notNull()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    latitude: doublePrecision('latitude').notNull(),
    longitude: doublePrecision('longitude').notNull(),
    location: geographyPoint('location').notNull(),
    source: locationSourceEnum('source').notNull(),
    accuracyMeters: doublePrecision('accuracy_meters'),
    label: text('label'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    unique('participant_locations_room_user_key').on(
      table.roomId,
      table.userId
    ),
    index('participant_locations_room_idx').on(table.roomId),
    check(
      'participant_locations_lat_chk',
      sql`${table.latitude} >= -90 AND ${table.latitude} <= 90`
    ),
    check(
      'participant_locations_lng_chk',
      sql`${table.longitude} >= -180 AND ${table.longitude} <= 180`
    ),
    check(
      'participant_locations_accuracy_chk',
      sql`${table.accuracyMeters} IS NULL OR ${table.accuracyMeters} > 0`
    ),
  ]
)

export const roomStates = pgTable('room_states', {
  roomId: uuid('room_id')
    .primaryKey()
    .references(() => rooms.id, { onDelete: 'cascade' }),
  locationRevision: integer('location_revision').notNull().default(0),
  optimizationStatus: text('optimization_status').notNull().default('idle'),
  optimizationRevision: integer('optimization_revision').notNull().default(0),
  optimization: jsonb('optimization'),
  venueCategory: text('venue_category').notNull().default('all'),
  venuesRevision: integer('venues_revision').notNull().default(0),
  venuesResult: jsonb('venues_result'),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .defaultNow()
    .notNull(),
})

export type Profile = typeof profiles.$inferSelect
export type NewProfile = typeof profiles.$inferInsert
export type Room = typeof rooms.$inferSelect
export type NewRoom = typeof rooms.$inferInsert
export type RoomMember = typeof roomMembers.$inferSelect
export type NewRoomMember = typeof roomMembers.$inferInsert
export type ParticipantLocation = typeof participantLocations.$inferSelect
export type NewParticipantLocation = typeof participantLocations.$inferInsert
export type RoomStatus = (typeof roomStatusEnum.enumValues)[number]
export type RoomMemberRole = (typeof roomMemberRoleEnum.enumValues)[number]
export type LocationSource = (typeof locationSourceEnum.enumValues)[number]
