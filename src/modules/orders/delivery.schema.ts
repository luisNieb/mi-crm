import { z } from 'zod'

export const FulfillmentTypeSchema = z.enum(['PICKUP', 'DELIVERY'])
export type FulfillmentType = z.infer<typeof FulfillmentTypeSchema>

/**
 * Construye la dirección persistida en Order.deliveryStreet.
 * Si el número exterior es "S/N", se guarda como "Calle S/N".
 */
export function formatDeliveryStreet(
  streetName: string,
  exteriorNumber: string
): string {
  const street = streetName.trim()
  const exterior = exteriorNumber.trim()
  if (/^s\/n$/i.test(exterior)) return `${street} S/N`
  return `${street} #${exterior}`
}

/**
 * Valida que una dirección combinada incluya un número exterior (#123) o S/N.
 * Sirve como respaldo para payloads antiguos o llamadas directas al servidor.
 */
export function hasStreetNumberOrSN(value: string): boolean {
  const street = value.trim()
  if (!street) return false
  if (/#\s*\S+/.test(street)) return true
  if (/(?:^|\s)s\/n(?:\s|$)/i.test(street)) return true
  // También acepta direcciones con número al final sin '#' (ej. "Av. Juárez 123-A").
  return /\s\d+[a-z]?(?:-\d+[a-z]?)?\s*$/i.test(street)
}

const optionalTrimmedString = (max: number) =>
  z.string().trim().max(max).nullable().optional()

/**
 * Campos de entrega compartidos entre cliente y servidor.
 * Cuando `fulfillmentType === 'DELIVERY'` los datos de entrega son obligatorios.
 */
export const DeliveryDetailsSchema = z
  .object({
    fulfillmentType: FulfillmentTypeSchema.default('PICKUP'),
    deliveryRecipient: optionalTrimmedString(120),
    deliveryPhone: optionalTrimmedString(30),
    streetName: optionalTrimmedString(160),
    exteriorNumber: optionalTrimmedString(30),
    deliveryStreet: optionalTrimmedString(220),
    deliveryCity: optionalTrimmedString(140),
    deliveryReferences: optionalTrimmedString(320),
  })
  .superRefine((data, ctx) => {
    if (data.fulfillmentType !== 'DELIVERY') return

    const recipient = data.deliveryRecipient?.trim() ?? ''
    if (recipient.length < 2) {
      ctx.addIssue({
        code: 'custom',
        path: ['deliveryRecipient'],
        message: 'Escribe el nombre de quien recibe.',
      })
    }

    const phoneDigits = (data.deliveryPhone ?? '').replace(/\D/g, '')
    if (phoneDigits.length < 10) {
      ctx.addIssue({
        code: 'custom',
        path: ['deliveryPhone'],
        message:
          'Escribe un teléfono de contacto válido (mínimo 10 dígitos).',
      })
    }

    if ((data.deliveryCity?.trim().length ?? 0) < 2) {
      ctx.addIssue({
        code: 'custom',
        path: ['deliveryCity'],
        message: 'Escribe la ciudad o colonia de entrega.',
      })
    }

    if ((data.deliveryReferences?.trim().length ?? 0) < 2) {
      ctx.addIssue({
        code: 'custom',
        path: ['deliveryReferences'],
        message: 'Agrega referencias de entrega.',
      })
    }

    const streetName = data.streetName?.trim() ?? ''
    const exteriorNumber = data.exteriorNumber?.trim() ?? ''
    const deliveryStreet = data.deliveryStreet?.trim() ?? ''
    const usesSplitFields = Boolean(streetName || exteriorNumber) || !deliveryStreet

    if (usesSplitFields) {
      if (streetName.length < 3) {
        ctx.addIssue({
          code: 'custom',
          path: ['streetName'],
          message: 'Escribe el nombre de la calle (mínimo 3 caracteres).',
        })
      }

      if (exteriorNumber.length < 1) {
        ctx.addIssue({
          code: 'custom',
          path: ['exteriorNumber'],
          message: 'Escribe el número exterior (o S/N).',
        })
      }

      if (deliveryStreet && !hasStreetNumberOrSN(deliveryStreet)) {
        ctx.addIssue({
          code: 'custom',
          path: ['deliveryStreet'],
          message: 'La dirección debe incluir número exterior o S/N.',
        })
      }
    } else if (deliveryStreet.length < 3) {
      ctx.addIssue({
        code: 'custom',
        path: ['deliveryStreet'],
        message: 'Escribe la calle y número de entrega.',
      })
    } else if (!hasStreetNumberOrSN(deliveryStreet)) {
      ctx.addIssue({
        code: 'custom',
        path: ['deliveryStreet'],
        message:
          'Incluye el número exterior o S/N en la dirección de entrega.',
      })
    }
  })

export type DeliveryDetailsInput = z.infer<typeof DeliveryDetailsSchema>
