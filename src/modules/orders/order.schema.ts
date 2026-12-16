import { z } from 'zod'
import { DeliveryDetailsSchema } from './delivery.schema'

export const SelectedAddonInputSchema = z.object({
  id: z.string().trim().min(1, 'El extra seleccionado no es válido.'),
  // El servidor ignora nombre/precio del cliente y recalcula desde la BD.
  // Se permiten para conservar snapshots al editar pedidos existentes.
  name: z.string().trim().optional(),
  price: z.number().nonnegative().optional(),
})

export const OrderItemInputSchema = z.object({
  productId: z.string().nullable().optional(),
  productName: z.string().min(1, 'El nombre del producto es obligatorio'),
  color: z.string().min(1, 'El color/acabado es obligatorio'),
  size: z.string().min(1, 'La talla/medida es obligatoria'),
  quantity: z.number().int().min(1, 'La cantidad mínima es 1'),
  unitPrice: z.number().nonnegative('El precio no puede ser negativo'),
  selectedAddons: z.array(SelectedAddonInputSchema).max(40).optional(),
})

const PendingOrderBaseSchema = z.object({
  storeId: z.string().min(1),
  customerId: z.string().min(1).optional().nullable(),
  customerName: z
    .string()
    .trim()
    .min(2, 'Escribe tu nombre para identificar tu pedido')
    .max(80),
  customerPhone: z.string().trim().max(25).optional(),
  isWholesale: z.boolean(),
  totalAmount: z.number().nonnegative(),
  couponCode: z.string().trim().max(40).nullable().optional(),
  redeemReward: z.boolean().optional(),
  notes: z.string().trim().max(300).nullable().optional(),
  items: z.array(OrderItemInputSchema).min(1, 'El carrito está vacío'),
})

export const CreatePendingOrderSchema = PendingOrderBaseSchema.and(
  DeliveryDetailsSchema
)

export const UpdateOrderDetailsSchema = z.object({
  orderId: z.string().min(1),
  customerName: z.string().trim().min(2).max(80),
  customerPhone: z.string().trim().max(25).nullable().optional(),
  totalAmount: z.number().nonnegative(),
  notes: z.string().trim().max(300).nullable().optional(),
  items: z.array(OrderItemInputSchema).min(1, 'El pedido debe tener al menos 1 artículo'),
})

/**
 * Contrato de ventas en mostrador.
 * Los campos de pago y descuentos quedan opcionales para que la UI y la
 * persistencia puedan crecer sin romper a los consumidores actuales.
 */
export const ManualOrderPaymentMethodSchema = z.enum([
  'CASH',
  'TRANSFER',
  'CARD',
])

export const CreateManualOrderSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.string().min(1, 'El producto es obligatorio'),
        color: z.string().trim().min(1, 'Selecciona la primera opción'),
        size: z.string().trim().min(1, 'Selecciona la segunda opción'),
        quantity: z.number().int().min(1, 'La cantidad mínima es 1'),
        selectedAddons: z
          .array(SelectedAddonInputSchema)
          .max(40)
          .optional(),
      })
    )
    .min(1, 'El carrito está vacío'),
  customerId: z.string().min(1).optional().nullable(),
  customerName: z.string().trim().max(80).optional(),
  notes: z.string().trim().max(300).optional(),
  redeemReward: z.boolean().optional(),
  /** Preparado para el corte de caja; aún no se muestra en la UI. */
  paymentMethod: ManualOrderPaymentMethodSchema.optional(),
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

export type ManualOrderPaymentMethod = z.infer<
  typeof ManualOrderPaymentMethodSchema
>
export type CreateManualOrderInput = z.infer<typeof CreateManualOrderSchema>

/** Orden serializada lista para `ReceiptPreviewModal` sin segunda consulta. */
export interface ManualOrderReceipt {
  id: string
  folio: number
  customerName: string
  customerPhone: string | null
  /** PREPARING en alimentos; COMPLETED en retail. */
  status: 'PREPARING' | 'COMPLETED'
  source: 'POS'
  isWholesale: boolean
  totalAmount: number
  discountAmount?: number
  notes: string | null
  confirmedAt: string | null
  createdAt: string
  paymentMethod: ManualOrderPaymentMethod | null
  cashReceived: number | null
  changeGiven: number | null
  items: {
    productName: string
    color: string
    size: string
    quantity: number
    unitPrice: number
    selectedAddons?: Array<{ id: string; name: string; price: number }>
    addonsTotal?: number
  }[]
}

export type CreateManualOrderResult =
  | { success: true; order: ManualOrderReceipt }
  | { success: false; error: string }

export type OrderItemInput = z.infer<typeof OrderItemInputSchema>
export type CreatePendingOrderInput = z.infer<typeof CreatePendingOrderSchema>
export type UpdateOrderDetailsInput = z.infer<typeof UpdateOrderDetailsSchema>
