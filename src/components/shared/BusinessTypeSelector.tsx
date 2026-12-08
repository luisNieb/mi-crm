'use client'

import { BusinessType } from "@/src/generated/prisma"



interface BusinessTypeOption {
  value: BusinessType
  label: string
  hint: string
}

const OPTIONS: BusinessTypeOption[] = [
  { value: 'CLOTHING', label: 'Ropa y Textil', hint: 'Color y Talla' },
  { value: 'FOOTWEAR', label: 'Zapatería', hint: 'Color y Número' },
  { value: 'JEWELRY', label: 'Joyería', hint: 'Material y Medida' },
  { value: 'GENERAL', label: 'Otro Comercio', hint: 'Variante general' },
]

interface BusinessTypeSelectorProps {
  value: BusinessType
  onChange: (value: BusinessType) => void
}

export function BusinessTypeSelector({ value, onChange }: BusinessTypeSelectorProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm font-medium text-gray-700">Giro de tu negocio</span>
      <div className="grid grid-cols-2 gap-2.5">
        {OPTIONS.map((option) => {
          const isSelected = value === option.value
          return (
            <button
              key={option.value}
              type="button"
              onClick={() => onChange(option.value)}
              className={`flex flex-col items-start rounded-xl border p-3 text-left transition-all cursor-pointer ${
                isSelected
                  ? 'border-gray-900 bg-gray-900 text-white shadow-xs'
                  : 'border-gray-200 bg-white text-gray-900 hover:border-gray-300'
              }`}
            >
              <span className="text-sm font-semibold">{option.label}</span>
              <span
                className={`text-xs mt-0.5 ${
                  isSelected ? 'text-gray-300' : 'text-gray-500'
                }`}
              >
                {option.hint}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}