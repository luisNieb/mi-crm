export type PaymentMethod = 'CASH' | 'TRANSFER' | 'CARD'

export const PAYMENT_METHOD_OPTIONS: ReadonlyArray<{
  value: PaymentMethod
  label: string
  shortLabel: string
  icon: string
}> = [
  { value: 'CASH', label: 'Efectivo', shortLabel: 'Efectivo', icon: '💵' },
  {
    value: 'TRANSFER',
    label: 'Transferencia',
    shortLabel: 'Transferencia',
    icon: '🏦',
  },
  { value: 'CARD', label: 'Tarjeta', shortLabel: 'Tarjeta', icon: '💳' },
]

export function getPaymentMethodLabel(
  method?: PaymentMethod | null
): string {
  switch (method) {
    case 'TRANSFER':
      return 'Transferencia'
    case 'CARD':
      return 'Tarjeta'
    case 'CASH':
    default:
      return 'Efectivo'
  }
}

export function getPaymentMethodIcon(method?: PaymentMethod | null): string {
  switch (method) {
    case 'TRANSFER':
      return '🏦'
    case 'CARD':
      return '💳'
    case 'CASH':
    default:
      return '💵'
  }
}
