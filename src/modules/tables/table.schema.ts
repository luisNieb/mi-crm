import { z } from 'zod'

export const TableCheckoutModeSchema = z.enum(['FULL', 'SPLIT_ITEMS'])

export const TableCheckoutPaymentMethodSchema = z.enum([
  'CASH',
  'TRANSFER',
  'CARD',
])

export const TableCheckoutSplitItemSchema = z.object({
  itemId: z.string().min(1, 'Partida inválida.'),
  quantityToPay: z
    .number()
    .int('La cantidad a pagar debe ser un número entero.')
    .min(1, 'La cantidad a pagar debe ser al menos 1.'),
})

export const CheckoutTableSessionSchema = z.object({
  sessionId: z.string().min(1, 'Cuenta de mesa inválida.'),
  mode: TableCheckoutModeSchema,
  paymentMethod: TableCheckoutPaymentMethodSchema,
  couponCode: z
    .string()
    .trim()
    .max(40, 'El código del cupón es demasiado largo.')
    .optional()
    .nullable(),
  tipAmount: z
    .number()
    .finite('La propina no es válida.')
    .min(0, 'La propina no puede ser negativa.')
    .optional(),
  splitItems: z
    .array(TableCheckoutSplitItemSchema)
    .max(200, 'Demasiadas partidas en un solo cobro.')
    .optional(),
  customerId: z.string().trim().min(1).optional().nullable(),
  customerName: z
    .string()
    .trim()
    .max(80, 'El nombre es demasiado largo.')
    .optional()
    .nullable(),
  redeemReward: z.boolean().optional(),
  notes: z
    .string()
    .trim()
    .max(300, 'Las notas son demasiado largas.')
    .optional()
    .nullable(),
  cashReceived: z
    .number()
    .finite('El monto recibido no es válido.')
    .nonnegative('El monto recibido no puede ser negativo.')
    .optional()
    .nullable(),
  changeGiven: z
    .number()
    .finite('El cambio no es válido.')
    .nonnegative('El cambio no puede ser negativo.')
    .optional()
    .nullable(),
})

export const MoveTableSessionSchema = z.object({
  sessionId: z.string().min(1, 'Cuenta de mesa inválida.'),
  targetTableId: z.string().min(1, 'Mesa destino inválida.'),
})

export const CancelTableAccountSchema = z.object({
  tableId: z.string().min(1, 'Mesa inválida.'),
})
