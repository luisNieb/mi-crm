'use client'

import {
  PAYMENT_METHOD_OPTIONS,
  type PaymentMethod,
} from './payment-method'

interface PaymentMethodSelectorProps {
  value: PaymentMethod
  onChange: (method: PaymentMethod) => void
  disabled?: boolean
  label?: string
}

export function PaymentMethodSelector({
  value,
  onChange,
  disabled = false,
  label = 'Método de pago',
}: PaymentMethodSelectorProps) {
  return (
    <div>
      <span className="mb-1 block text-[11px] font-semibold text-gray-600">
        {label}
      </span>
      <div
        role="group"
        aria-label={label}
        className="flex flex-wrap gap-1.5"
      >
        {PAYMENT_METHOD_OPTIONS.map((option) => {
          const isActive = value === option.value
          return (
            <button
              key={option.value}
              type="button"
              disabled={disabled}
              aria-pressed={isActive}
              onClick={() => onChange(option.value)}
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${
                isActive
                  ? 'border-gray-900 bg-gray-900 text-white'
                  : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300 hover:bg-gray-50'
              }`}
            >
              <span aria-hidden>{option.icon}</span>
              {option.shortLabel}
            </button>
          )
        })}
      </div>
    </div>
  )
}
