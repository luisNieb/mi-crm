import { z } from 'zod'

import { EVENT_RESERVATION_STATUSES } from './event.types'
import {
  extractCalendarDateKey,
  isValidTimeRange,
  normalizeTimeString,
} from './event-rules'

const nullableTrimmedString = (maxLength: number, maxErrorMessage: string) =>
  z.preprocess(
    (value) => {
      if (value === undefined || value === null) return null
      if (typeof value !== 'string') return value
      const trimmed = value.trim()
      return trimmed.length > 0 ? trimmed : null
    },
    z.string().max(maxLength, maxErrorMessage).nullable()
  )

const nullableIdSchema = z.preprocess(
  (value) => {
    if (value === undefined || value === null) return null
    if (typeof value !== 'string') return value
    const trimmed = value.trim()
    return trimmed.length > 0 ? trimmed : null
  },
  z.string().min(1, 'Identificador inválido.').nullable()
)

const normalizeUniqueIdArray = (value: unknown) => {
  if (!Array.isArray(value)) return value
  const cleaned = value
    .filter((entry): entry is string => typeof entry === 'string')
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0)
  return Array.from(new Set(cleaned))
}

const tableIdsArraySchema = z.preprocess(
  normalizeUniqueIdArray,
  z
    .array(z.string().min(1, 'Mesa inválida.'))
    .max(50, 'Demasiadas mesas seleccionadas.')
)

const optionalTableIdsSchema = z.preprocess(
  (value) => {
    if (value === undefined || value === null) return undefined
    return normalizeUniqueIdArray(value)
  },
  z
    .array(z.string().min(1, 'Mesa inválida.'))
    .max(50, 'Demasiadas mesas seleccionadas.')
    .optional()
)

const nullablePositiveIntSchema = (max: number, label: string) =>
  z.preprocess(
    (value) => {
      if (value === undefined || value === null || value === '') return null
      return value
    },
    z.coerce
      .number()
      .int(`${label} debe ser un número entero.`)
      .min(1, `${label} debe ser al menos 1.`)
      .max(max, `${label} excede el límite permitido.`)
      .nullable()
  )

const nullableMoneySchema = (label: string) =>
  z.preprocess(
    (value) => {
      if (value === undefined || value === null || value === '') return null
      return value
    },
    z.coerce
      .number()
      .finite(`${label} no es válido.`)
      .min(0, `${label} no puede ser negativo.`)
      .max(1000000, `${label} excede el límite permitido.`)
      .nullable()
  )

export const eventTimeSchema = z.preprocess(
  (value) => {
    if (typeof value !== 'string') return value
    return normalizeTimeString(value) ?? value.trim()
  },
  z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Usa un horario válido en formato HH:mm.')
)

export const eventDateSchema = z
  .string()
  .trim()
  .refine((value) => extractCalendarDateKey(value) !== null, {
    message: 'Selecciona una fecha válida.',
  })

const customerPhoneSchema = z
  .string()
  .trim()
  .min(8, 'Escribe un teléfono de contacto válido.')
  .max(25, 'El teléfono es demasiado largo.')
  .refine((value) => value.replace(/\D/g, '').length >= 10, {
    message: 'El teléfono debe incluir al menos 10 dígitos.',
  })

export const eventSettingsSchema = z.object({
  eventsEnabled: z.boolean(),
  eventBufferMinutes: z.coerce
    .number()
    .int('El tiempo de margen debe ser un número entero.')
    .min(0, 'El margen no puede ser negativo.')
    .max(240, 'El margen máximo es de 240 minutos.'),
  eventDefaultHours: z.coerce
    .number()
    .int('La duración predeterminada debe ser un número entero.')
    .min(1, 'La duración mínima es de 1 hora.')
    .max(24, 'La duración máxima es de 24 horas.'),
  eventMaxGuests: nullablePositiveIntSchema(10000, 'El máximo de invitados').optional(),
  eventDepositRequired: z.boolean(),
  eventDepositDefaultAmount: nullableMoneySchema('El anticipo predeterminado').optional(),
})

export const eventSpaceSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Escribe el nombre del espacio.')
    .max(80, 'El nombre del espacio es demasiado largo.'),
  capacity: z.coerce
    .number()
    .int('La capacidad debe ser un número entero.')
    .min(1, 'La capacidad mínima es 1 persona.')
    .max(10000, 'La capacidad es demasiado alta.'),
  description: nullableTrimmedString(
    400,
    'La descripción del espacio es demasiado larga.'
  ).optional(),
  isActive: z.boolean().optional().default(true),
})

export const createPublicEventReservationSchema = z
  .object({
    storeSlug: z
      .string()
      .trim()
      .min(1, 'Tienda inválida.')
      .max(120, 'Tienda inválida.'),
    spaceId: nullableIdSchema.optional(),
    tableIds: optionalTableIdsSchema,
    customerName: z
      .string()
      .trim()
      .min(2, 'Escribe tu nombre completo.')
      .max(100, 'El nombre es demasiado largo.'),
    customerPhone: customerPhoneSchema,
    eventType: z
      .string()
      .trim()
      .min(2, 'Indica el tipo de evento.')
      .max(80, 'El tipo de evento es demasiado largo.'),
    eventDate: eventDateSchema,
    startTime: eventTimeSchema,
    endTime: eventTimeSchema.optional(),
    guestCount: z.coerce
      .number()
      .int('El número de invitados debe ser un número entero.')
      .min(1, 'Debe haber al menos 1 invitado.')
      .max(10000, 'El número de invitados es demasiado alto.'),
    notes: nullableTrimmedString(
      600,
      'Las notas no pueden superar 600 caracteres.'
    ).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.endTime && !isValidTimeRange(data.startTime, data.endTime)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['endTime'],
        message: 'La hora de fin debe ser posterior a la hora de inicio.',
      })
    }
  })

export const createManualEventReservationSchema = z
  .object({
    spaceId: nullableIdSchema.optional(),
    tableIds: optionalTableIdsSchema,
    customerName: z
      .string()
      .trim()
      .min(2, 'Escribe el nombre del cliente.')
      .max(100, 'El nombre es demasiado largo.'),
    customerPhone: customerPhoneSchema,
    eventType: z
      .string()
      .trim()
      .min(2, 'Indica el tipo de evento.')
      .max(80, 'El tipo de evento es demasiado largo.'),
    eventDate: eventDateSchema,
    startTime: eventTimeSchema,
    endTime: eventTimeSchema,
    guestCount: z.coerce
      .number()
      .int('El número de invitados debe ser un número entero.')
      .min(1, 'Debe haber al menos 1 invitado.')
      .max(10000, 'El número de invitados es demasiado alto.'),
    notes: nullableTrimmedString(
      600,
      'Las notas no pueden superar 600 caracteres.'
    ).optional(),
    depositAmount: nullableMoneySchema('El monto de anticipo').optional(),
    depositPaid: z.boolean().optional().default(false),
    status: z.enum(EVENT_RESERVATION_STATUSES).optional().default('PENDING'),
  })
  .superRefine((data, ctx) => {
    if (!isValidTimeRange(data.startTime, data.endTime)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['endTime'],
        message: 'La hora de fin debe ser posterior a la hora de inicio.',
      })
    }
  })

export const updateEventReservationStatusSchema = z.object({
  reservationId: z.string().trim().min(1, 'Reservación inválida.'),
  status: z.enum(EVENT_RESERVATION_STATUSES),
})

export const confirmEventReservationSchema = z.object({
  reservationId: z.string().trim().min(1, 'Reservación inválida.'),
  tableIds: optionalTableIdsSchema,
})

export const assignTablesSchema = z.object({
  reservationId: z.string().trim().min(1, 'Reservación inválida.'),
  tableIds: tableIdsArraySchema,
})

export const updateEventDepositSchema = z.object({
  reservationId: z.string().trim().min(1, 'Reservación inválida.'),
  depositAmount: nullableMoneySchema('El monto de anticipo').optional(),
  depositPaid: z.boolean(),
})

export const eventReservationFiltersSchema = z.object({
  status: z.enum(EVENT_RESERVATION_STATUSES).optional(),
  spaceId: nullableIdSchema.optional(),
  dateFrom: eventDateSchema.optional(),
  dateTo: eventDateSchema.optional(),
  search: z.string().trim().max(100).optional(),
})

export const getPublicEventAvailabilitySchema = z.object({
  storeSlug: z
    .string()
    .trim()
    .min(1, 'Tienda inválida.')
    .max(120, 'Tienda inválida.'),
  eventDate: eventDateSchema,
  spaceId: nullableIdSchema.optional(),
  startTime: eventTimeSchema.optional(),
  endTime: eventTimeSchema.optional(),
})

export type EventSettingsInput = z.input<typeof eventSettingsSchema>
export type EventSettingsParsed = z.output<typeof eventSettingsSchema>

export type EventSpaceInput = z.input<typeof eventSpaceSchema>
export type EventSpaceParsed = z.output<typeof eventSpaceSchema>

export type CreatePublicEventReservationInput = z.input<
  typeof createPublicEventReservationSchema
>
export type CreatePublicEventReservationParsed = z.output<
  typeof createPublicEventReservationSchema
>

export type CreateManualEventReservationInput = z.input<
  typeof createManualEventReservationSchema
>
export type CreateManualEventReservationParsed = z.output<
  typeof createManualEventReservationSchema
>

export type UpdateEventReservationStatusInput = z.input<
  typeof updateEventReservationStatusSchema
>
export type UpdateEventReservationStatusParsed = z.output<
  typeof updateEventReservationStatusSchema
>

export type ConfirmEventReservationInput = z.input<
  typeof confirmEventReservationSchema
>
export type ConfirmEventReservationParsed = z.output<
  typeof confirmEventReservationSchema
>

export type AssignTablesInput = z.input<typeof assignTablesSchema>
export type AssignTablesParsed = z.output<typeof assignTablesSchema>

export type UpdateEventDepositInput = z.input<typeof updateEventDepositSchema>
export type UpdateEventDepositParsed = z.output<typeof updateEventDepositSchema>

export type EventReservationFiltersInput = z.input<
  typeof eventReservationFiltersSchema
>
export type EventReservationFiltersParsed = z.output<
  typeof eventReservationFiltersSchema
>

export type GetPublicEventAvailabilityInput = z.input<
  typeof getPublicEventAvailabilitySchema
>
export type GetPublicEventAvailabilityParsed = z.output<
  typeof getPublicEventAvailabilitySchema
>
