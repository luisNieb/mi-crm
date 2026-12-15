import { z } from 'zod'
import { isValidPhone, normalizePhone } from './loyalty.phone'

export const LoyaltyTypeSchema = z.enum(['STAMPS', 'POINTS'])

export const UpdateLoyaltySettingsSchema = z.object({
  loyaltyEnabled: z.boolean(),
  loyaltyType: LoyaltyTypeSchema,
  loyaltyTarget: z.coerce
    .number('Ingresa una meta válida.')
    .int('La meta debe ser un número entero.')
    .min(1, 'La meta debe ser al menos 1.')
    .max(1000, 'La meta no puede ser mayor a 1000.'),
  loyaltyRewardDescription: z
    .string()
    .trim()
    .max(160, 'La descripción es demasiado larga.')
    .optional()
    .nullable(),
  loyaltyRewardDiscount: z.coerce
    .number('Ingresa un descuento válido.')
    .finite('Ingresa un descuento válido.')
    .min(0, 'El descuento no puede ser negativo.')
    .max(1000000, 'El descuento es demasiado alto.')
    .default(0),
})

export type UpdateLoyaltySettingsInput = z.infer<
  typeof UpdateLoyaltySettingsSchema
>

export const PhoneSchema = z
  .string()
  .trim()
  .min(1, 'Ingresa tu teléfono.')
  .transform(normalizePhone)
  .refine(
    isValidPhone,
    'Ingresa un teléfono válido de 10 dígitos.'
  )

const OptionalProfileText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} es demasiado largo.`)
    .optional()
    .nullable()
    .transform((value) => {
      const trimmed = value?.trim()
      return trimmed ? trimmed : null
    })

export const LookupOrRegisterCustomerSchema = z.object({
  storeSlug: z.string().trim().min(1, 'Tienda no válida.'),
  phone: PhoneSchema,
  name: z
    .string()
    .trim()
    .min(2, 'Escribe tu nombre (mínimo 2 caracteres).')
    .max(80, 'El nombre es demasiado largo.')
    .optional(),
  deliveryAddress: OptionalProfileText(240, 'La dirección'),
  deliveryReferences: OptionalProfileText(240, 'Las referencias'),
})

export type LookupOrRegisterCustomerInput = z.input<
  typeof LookupOrRegisterCustomerSchema
>

export const UpdateCustomerProfileSchema = z.object({
  storeSlug: z.string().trim().min(1, 'Tienda no válida.'),
  phone: PhoneSchema,
  name: z
    .string()
    .trim()
    .min(2, 'Escribe tu nombre (mínimo 2 caracteres).')
    .max(80, 'El nombre es demasiado largo.'),
  deliveryAddress: OptionalProfileText(240, 'La dirección'),
  deliveryReferences: OptionalProfileText(240, 'Las referencias'),
})

export type UpdateCustomerProfileInput = z.input<
  typeof UpdateCustomerProfileSchema
>

export const SearchCustomersForPosSchema = z
  .string()
  .trim()
  .max(80, 'La búsqueda es demasiado larga.')

export const QuickCreateCustomerSchema = z.object({
  phone: PhoneSchema,
  name: z
    .string()
    .trim()
    .min(2, 'Escribe el nombre del cliente (mínimo 2 caracteres).')
    .max(80, 'El nombre es demasiado largo.'),
})

export type QuickCreateCustomerInput = z.input<
  typeof QuickCreateCustomerSchema
>

export const AdjustCustomerLoyaltySchema = z.object({
  customerId: z.string().trim().min(1, 'Cliente inválido.'),
  delta: z.coerce
    .number('Ingresa un ajuste válido.')
    .int('El ajuste debe ser un número entero.')
    .refine((value) => value !== 0, 'El ajuste no puede ser 0.'),
  notes: z
    .string()
    .trim()
    .max(200, 'La nota es demasiado larga.')
    .optional()
    .nullable(),
})

export type AdjustCustomerLoyaltyInput = z.input<
  typeof AdjustCustomerLoyaltySchema
>
