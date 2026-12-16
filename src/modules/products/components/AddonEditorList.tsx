'use client'

import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'

export interface EditableAddon {
  key: string
  id?: string
  name: string
  price: string
  isAvailable: boolean
}

let addonSequence = 0

export function createEditableAddon(
  partial: Partial<Omit<EditableAddon, 'key'>> = {}
): EditableAddon {
  addonSequence += 1
  return {
    key: `addon-${Date.now()}-${addonSequence}`,
    id: partial.id,
    name: partial.name ?? '',
    price: partial.price ?? '',
    isAvailable: partial.isAvailable ?? true,
  }
}

export function parseAddonPriceInput(value: string): number | null {
  const normalized = value.trim().replace(',', '.')
  if (!normalized) return 0
  const parsed = Number(normalized)
  if (!Number.isFinite(parsed) || parsed < 0) return null
  return Math.round((parsed + Number.EPSILON) * 100) / 100
}

export function toAddonPayload(addons: EditableAddon[]):
  | {
      ok: true
      addons: Array<{
        id?: string
        name: string
        price: number
        isAvailable: boolean
      }>
    }
  | { ok: false; error: string } {
  const result: Array<{
    id?: string
    name: string
    price: number
    isAvailable: boolean
  }> = []

  for (const addon of addons) {
    const name = addon.name.trim()
    if (!name) {
      if (addon.price.trim() === '' && !addon.id) continue
      return {
        ok: false,
        error: 'Cada extra debe tener un nombre.',
      }
    }
    const price = parseAddonPriceInput(addon.price || '0')
    if (price === null) {
      return {
        ok: false,
        error: `El precio de "${name}" no es válido.`,
      }
    }
    result.push({
      ...(addon.id ? { id: addon.id } : {}),
      name,
      price,
      isAvailable: addon.isAvailable,
    })
  }

  return { ok: true, addons: result }
}

interface AddonEditorListProps {
  addons: EditableAddon[]
  onChange: (next: EditableAddon[]) => void
  disabled?: boolean
  title?: string
  description?: string
}

export function AddonEditorList({
  addons,
  onChange,
  disabled = false,
  title = 'Extras / Modificadores opcionales',
  description = 'Agrega opciones con costo adicional que el cliente podrá elegir (ej. Extra pepperoni +$15, Orilla de queso +$20). Usa $0 para extras gratuitos.',
}: AddonEditorListProps) {
  const updateAt = (index: number, patch: Partial<EditableAddon>) => {
    onChange(
      addons.map((addon, currentIndex) =>
        currentIndex === index ? { ...addon, ...patch } : addon
      )
    )
  }

  const move = (index: number, direction: -1 | 1) => {
    const target = index + direction
    if (target < 0 || target >= addons.length) return
    const next = [...addons]
    const [item] = next.splice(index, 1)
    next.splice(target, 0, item)
    onChange(next)
  }

  const remove = (index: number) => {
    onChange(addons.filter((_, currentIndex) => currentIndex !== index))
  }

  return (
    <div className="rounded-xl border border-gray-200 bg-gray-50 p-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold text-gray-900">{title}</p>
          <p className="mt-0.5 text-[10px] leading-snug text-gray-500">
            {description}
          </p>
        </div>
        <button
          type="button"
          disabled={disabled}
          onClick={() => onChange([...addons, createEditableAddon()])}
          className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-gray-700 transition-colors hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden />
          Agregar extra
        </button>
      </div>

      {addons.length === 0 ? (
        <p className="mt-3 rounded-lg border border-dashed border-gray-300 bg-white px-3 py-2.5 text-center text-[11px] text-gray-500">
          Sin extras por ahora. Agrega modificadores opcionales si este producto
          los permite.
        </p>
      ) : (
        <div className="mt-3 flex flex-col gap-2">
          {addons.map((addon, index) => (
            <div
              key={addon.key}
              className={`rounded-xl border bg-white p-2.5 ${
                addon.isAvailable ? 'border-gray-200' : 'border-gray-200 opacity-70'
              }`}
            >
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={addon.name}
                  disabled={disabled}
                  onChange={(event) =>
                    updateAt(index, { name: event.target.value })
                  }
                  placeholder="Ej. Extra pepperoni"
                  aria-label={`Nombre del extra ${index + 1}`}
                  className="h-9 min-w-0 flex-1 rounded-lg border border-gray-300 bg-white px-2.5 text-xs font-semibold text-gray-900 placeholder:font-normal placeholder:text-gray-400 focus:border-gray-900 focus:outline-none disabled:opacity-50"
                />
                <div className="relative w-28 shrink-0">
                  <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-gray-400">
                    +$
                  </span>
                  <input
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step="0.01"
                    value={addon.price}
                    disabled={disabled}
                    onChange={(event) =>
                      updateAt(index, { price: event.target.value })
                    }
                    placeholder="0.00"
                    aria-label={`Precio del extra ${index + 1}`}
                    className="h-9 w-full rounded-lg border border-gray-300 bg-white pl-7 pr-2 text-right text-xs font-bold text-gray-900 placeholder:font-normal placeholder:text-gray-400 focus:border-gray-900 focus:outline-none disabled:opacity-50"
                  />
                </div>
              </div>

              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-gray-600">
                  <input
                    type="checkbox"
                    checked={addon.isAvailable}
                    disabled={disabled}
                    onChange={(event) =>
                      updateAt(index, { isAvailable: event.target.checked })
                    }
                    className="h-3.5 w-3.5 rounded border-gray-300 text-emerald-600 focus:ring-emerald-600 disabled:cursor-not-allowed"
                  />
                  {addon.isAvailable ? 'Disponible' : 'No disponible'}
                </label>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={disabled || index === 0}
                    onClick={() => move(index, -1)}
                    aria-label={`Subir extra ${index + 1}`}
                    title="Subir"
                    className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-gray-200 text-gray-500 transition-colors hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-30"
                  >
                    <ArrowUp className="h-3.5 w-3.5" aria-hidden />
                  </button>
                  <button
                    type="button"
                    disabled={disabled || index === addons.length - 1}
                    onClick={() => move(index, 1)}
                    aria-label={`Bajar extra ${index + 1}`}
                    title="Bajar"
                    className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-gray-200 text-gray-500 transition-colors hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-30"
                  >
                    <ArrowDown className="h-3.5 w-3.5" aria-hidden />
                  </button>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => remove(index)}
                    aria-label={`Quitar extra ${index + 1}`}
                    title="Quitar"
                    className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-red-100 bg-red-50 text-red-600 transition-colors hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
