import { z } from 'zod'

export const OrderItemInputSchema = z.object({
  productId: z.string().nullable().optional(),
  productName: z.string().min(1, 'El nombre del producto es obligatorio'),
  color: z.string().min(1, 'El color/acabado es obligatorio'),
  size: z.string().min(1, 'La talla/medida es obligatoria'),
  quantity: z.number().int().min(1, 'La cantidad mínima es 1'),
  unitPrice: z.number().nonnegative('El precio no puede ser negativo'),
})

export const CreatePendingOrderSchema = z.object({
  storeId: z.string().min(1),
  customerName: z
    .string()
    .trim()
    .min(2, 'Escribe tu nombre para identificar tu pedido')
    .max(80),
  customerPhone: z.string().trim().max(25).optional(),
  isWholesale: z.boolean(),
  totalAmount: z.number().nonnegative(),
  notes: z.string().trim().max(300).nullable().optional(),
  items: z.array(OrderItemInputSchema).min(1, 'El carrito está vacío'),
})

export const UpdateOrderDetailsSchema = z.object({
  orderId: z.string().min(1),
  customerName: z.string().trim().min(2).max(80),
  customerPhone: z.string().trim().max(25).nullable().optional(),
  totalAmount: z.number().nonnegative(),
  notes: z.string().trim().max(300).nullable().optional(),
  items: z.array(OrderItemInputSchema).min(1, 'El pedido debe tener al menos 1 artículo'),
})

export type OrderItemInput = z.infer<typeof OrderItemInputSchema>
export type CreatePendingOrderInput = z.infer<typeof CreatePendingOrderSchema>
export type UpdateOrderDetailsInput = z.infer<typeof UpdateOrderDetailsSchema>