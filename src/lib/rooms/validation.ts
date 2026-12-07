import { z } from 'zod'

export const roomPinSchema = z
  .string()
  .trim()
  .regex(/^\d{4}$/, 'Enter a valid 4-digit room PIN.')

export const inviteTokenSchema = z
  .string()
  .trim()
  .min(16, 'Invalid invitation token.')
  .max(128, 'Invalid invitation token.')
  .regex(/^[A-Za-z0-9_-]+$/, 'Invalid invitation token.')

export const roomIdSchema = z.string().uuid('Invalid room identifier.')
