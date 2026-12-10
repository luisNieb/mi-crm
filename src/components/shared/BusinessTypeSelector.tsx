'use client'

import { BusinessType } from '@/src/generated/prisma'
import { BUSINESS_PRESETS } from '@/src/config/business-presets'

const ORDERED_TYPES: BusinessType[] = [
  'CLOTHING',
  'FOOTWEAR',
  'FOOD',
  'BEAUTY',
  'JEWELRY',
  'GENERAL',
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
        {ORDERED_TYPES.map((type) => {
          const preset = BUSINESS_PRESETS[type]
          const isSelected = value === type
          return (
            <button
              key={type}
              type="button"
              onClick={() => onChange(type)}
              className={`flex flex-col items-start rounded-xl border p-3 text-left transition-all cursor-pointer ${
                isSelected
                  ? 'border-gray-900 bg-gray-900 text-white shadow-xs'
                  : 'border-gray-200 bg-white text-gray-900 hover:border-gray-300'
              }`}
            >
              <span className="text-sm font-semibold">{preset.label}</span>
              <span
                className={`text-xs mt-0.5 ${
                  isSelected ? 'text-gray-300' : 'text-gray-500'
                }`}
              >
                {preset.option1Label} y {preset.option2Label}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}