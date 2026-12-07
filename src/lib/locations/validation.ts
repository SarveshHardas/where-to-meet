import { z } from 'zod'

export const locationSourceSchema = z.enum([
  'current_location',
  'map_selection',
  'address_search',
])

export const locationInputSchema = z
  .object({
    latitude: z
      .number()
      .finite('Latitude must be a valid number.')
      .min(-90, 'Latitude must be between -90 and 90.')
      .max(90, 'Latitude must be between -90 and 90.'),
    longitude: z
      .number()
      .finite('Longitude must be a valid number.')
      .min(-180, 'Longitude must be between -180 and 180.')
      .max(180, 'Longitude must be between -180 and 180.'),
    source: locationSourceSchema,
    accuracyMeters: z
      .number()
      .finite()
      .positive('Accuracy must be positive.')
      .max(100_000)
      .nullable()
      .optional(),
    label: z
      .string()
      .trim()
      .max(160, 'Location label must be 160 characters or fewer.')
      .nullable()
      .optional(),
  })
  .superRefine((val, ctx) => {
    if (
      val.accuracyMeters !== null &&
      val.accuracyMeters !== undefined &&
      val.source !== 'current_location'
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['accuracyMeters'],
        message:
          'GPS accuracy is only valid when source is current_location.',
      })
    }
  })

export type LocationInput = z.infer<typeof locationInputSchema>
