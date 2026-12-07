import { sql } from 'drizzle-orm'
import {
  check,
  index,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core'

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

export type Profile = typeof profiles.$inferSelect
export type NewProfile = typeof profiles.$inferInsert
export type Room = typeof rooms.$inferSelect
export type NewRoom = typeof rooms.$inferInsert
export type RoomMember = typeof roomMembers.$inferSelect
export type NewRoomMember = typeof roomMembers.$inferInsert
export type RoomStatus = (typeof roomStatusEnum.enumValues)[number]
export type RoomMemberRole = (typeof roomMemberRoleEnum.enumValues)[number]
