'use client'


import { Input } from '@/src/components/ui/Input'
import { WholesaleRuleType } from '@/src/generated/prisma'

interface WholesaleRuleConfiguratorProps {
  ruleType: WholesaleRuleType
  minPieces: number
  minAmount: number
  onChangeRuleType: (rule: WholesaleRuleType) => void
  onChangeMinPieces: (val: number) => void
  onChangeMinAmount: (val: number) => void
}

const RULE_OPTIONS: {
  value: WholesaleRuleType
  title: string
  description: string
}[] = [
  {
    value: 'MIN_PIECES',
    title: 'Piezas surtidas en todo el pedido',
    description: 'Ej. Llevando 6 piezas combinadas aplica mayoreo.',
  },
  {
    value: 'PER_MODEL',
    title: 'Piezas mínimas por mismo modelo',
    description: 'Ej. 3 piezas del mismo modelo desbloquean mayoreo.',
  },
  {
    value: 'MIN_AMOUNT',
    title: 'Monto mínimo de compra ($ MXN)',
    description: 'Ej. Compras desde $1,500 MXN aplican mayoreo.',
  },
]

export function WholesaleRuleConfigurator({
  ruleType,
  minPieces,
  minAmount,
  onChangeRuleType,
  onChangeMinPieces,
  onChangeMinAmount,
}: WholesaleRuleConfiguratorProps) {
  const previewText =
    ruleType === 'MIN_PIECES'
      ? `Mayoreo desde ${minPieces} piezas surtidas`
      : ruleType === 'PER_MODEL'
      ? `Mayoreo llevando ${minPieces}+ piezas del mismo modelo`
      : `Mayoreo en compras desde $${minAmount.toLocaleString('es-MX')} MXN`

  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs flex flex-col gap-3.5">
      <div>
        <h2 className="text-sm font-bold text-gray-900">Reglas de Mayoreo</h2>
        <p className="text-xs text-gray-500 mt-0.5">
          El carrito calculará automáticamente cuándo aplicar el precio de mayoreo.
        </p>
      </div>

      <div className="flex flex-col gap-2">
        {RULE_OPTIONS.map((opt) => {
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
              ? 'Cantidad mínima de piezas surtidas'
              : 'Cantidad mínima por modelo'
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
          label="Compra mínima para mayoreo ($ MXN)"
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