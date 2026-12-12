'use client'


import { Input } from '@/src/components/ui/Input'
import { WholesaleRuleType } from '@/src/generated/prisma'
import { getStoreLabels } from '@/src/lib/store-labels'

type StoreLabels = ReturnType<typeof getStoreLabels>

interface WholesaleRuleConfiguratorProps {
  labels: StoreLabels
  ruleType: WholesaleRuleType
  minPieces: number
  minAmount: number
  onChangeRuleType: (rule: WholesaleRuleType) => void
  onChangeMinPieces: (val: number) => void
  onChangeMinAmount: (val: number) => void
}

export function WholesaleRuleConfigurator({
  labels,
  ruleType,
  minPieces,
  minAmount,
  onChangeRuleType,
  onChangeMinPieces,
  onChangeMinAmount,
}: WholesaleRuleConfiguratorProps) {
  const { wholesaleLabel, isFood, itemSingular } = labels
  const wholesale = wholesaleLabel.toLowerCase()
  const unitPlural = isFood ? 'productos' : 'piezas'
  // Concordancia del adjetivo: "productos surtidos" / "piezas surtidas".
  const pluralSuffix = isFood ? 'os' : 'as'

  const ruleOptions: {
    value: WholesaleRuleType
    title: string
    description: string
  }[] = [
    {
      value: 'MIN_PIECES',
      title: `${isFood ? 'Productos' : 'Piezas'} surtid${pluralSuffix} en todo el pedido`,
      description: `Ej. Llevando 6 ${unitPlural} combinad${pluralSuffix} aplica ${wholesale}.`,
    },
    {
      value: 'PER_MODEL',
      title: `${isFood ? 'Productos mínimos' : 'Piezas mínimas'} por mismo ${itemSingular}`,
      description: `Ej. 3 ${unitPlural} del mismo ${itemSingular} desbloquean ${wholesale}.`,
    },
    {
      value: 'MIN_AMOUNT',
      title: 'Monto mínimo de compra ($ MXN)',
      description: `Ej. Compras desde $1,500 MXN aplican ${wholesale}.`,
    },
  ]

  const previewText =
    ruleType === 'MIN_PIECES'
      ? `${wholesaleLabel} desde ${minPieces} ${unitPlural} surtid${pluralSuffix}`
      : ruleType === 'PER_MODEL'
      ? `${wholesaleLabel} llevando ${minPieces}+ ${unitPlural} del mismo ${itemSingular}`
      : `${wholesaleLabel} en compras desde $${minAmount.toLocaleString('es-MX')} MXN`

  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs flex flex-col gap-3.5">
      <div>
        <h2 className="text-sm font-bold text-gray-900">
          Reglas de {wholesaleLabel}
        </h2>
        <p className="text-xs text-gray-500 mt-0.5">
          El carrito calculará automáticamente cuándo aplicar el precio de{' '}
          {wholesale}.
        </p>
      </div>

      <div className="flex flex-col gap-2">
        {ruleOptions.map((opt) => {
          const active = ruleType === opt.value
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => onChangeRuleType(opt.value)}
              className={`flex flex-col rounded-xl border p-3 text-left transition-all cursor-pointer ${
                active
                  ? 'border-gray-900 bg-gray-900 text-white'
                  : 'border-gray-200 bg-white text-gray-900 hover:border-gray-300'
              }`}
            >
              <span className="text-xs font-bold">{opt.title}</span>
              <span
                className={`text-[11px] mt-0.5 ${
                  active ? 'text-gray-300' : 'text-gray-500'
                }`}
              >
                {opt.description}
              </span>
            </button>
          )
        })}
      </div>

      {(ruleType === 'MIN_PIECES' || ruleType === 'PER_MODEL') && (
        <Input
          label={
            ruleType === 'MIN_PIECES'
              ? 'Cantidad mínima en el pedido'
              : `Cantidad mínima por ${itemSingular}`
          }
          type="number"
          inputMode="numeric"
          min={1}
          value={minPieces}
          onChange={(e) => onChangeMinPieces(Math.max(1, Number(e.target.value) || 1))}
        />
      )}

      {ruleType === 'MIN_AMOUNT' && (
        <Input
          label="Monto mínimo ($ MXN)"
          type="number"
          inputMode="numeric"
          min={1}
          value={minAmount}
          onChange={(e) => onChangeMinAmount(Math.max(0, Number(e.target.value) || 0))}
        />
      )}

      {/* Vista previa del cintillo público */}
      <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
        Vista previa en tu catálogo: <strong>🏷️ {previewText}</strong>
      </div>
    </section>
  )
}
