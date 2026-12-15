'use client'

import { useEffect, useRef, useState } from 'react'
import { Gift, Search, UserPlus, X } from 'lucide-react'

import {
  calculateLoyaltyProgress,
  getRewardSummary,
  loyaltyUnitLabel,
} from './loyalty.progress'
import {
  quickCreateCustomerAction,
  searchCustomersForPosAction,
} from './loyalty.actions'
import type {
  CustomerSnapshot,
  LoyaltyProgramConfig,
} from './loyalty.types'

interface CustomerQuickPickerProps {
  primaryColor: string
  loyalty: LoyaltyProgramConfig
  selectedCustomer: CustomerSnapshot | null
  onSelectCustomer: (customer: CustomerSnapshot | null) => void
  redeemReward: boolean
  onRedeemChange: (value: boolean) => void
  disabled?: boolean
}

export function CustomerQuickPicker({
  primaryColor,
  loyalty,
  selectedCustomer,
  onSelectCustomer,
  redeemReward,
  onRedeemChange,
  disabled = false,
}: CustomerQuickPickerProps) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<CustomerSnapshot[]>([])
  const [isSearching, setIsSearching] = useState(false)
  const [searchError, setSearchError] = useState<string | null>(null)
  const [showCreate, setShowCreate] = useState(false)
  const [createName, setCreateName] = useState('')
  const [createPhone, setCreatePhone] = useState('')
  const [isCreating, setIsCreating] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)

  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const searchRequestRef = useRef(0)

  useEffect(() => {
    return () => {
      searchRequestRef.current += 1
      if (searchTimerRef.current) clearTimeout(searchTimerRef.current)
    }
  }, [])

  const resetSearch = () => {
    if (searchTimerRef.current) {
      clearTimeout(searchTimerRef.current)
      searchTimerRef.current = null
    }
    searchRequestRef.current += 1
    setQuery('')
    setResults([])
    setIsSearching(false)
    setSearchError(null)
  }

  const runSearch = (raw: string) => {
    if (searchTimerRef.current) {
      clearTimeout(searchTimerRef.current)
      searchTimerRef.current = null
    }

    const requestId = ++searchRequestRef.current
    const trimmed = raw.trim()
    setSearchError(null)

    if (!trimmed) {
      setResults([])
      setIsSearching(false)
      return
    }

    setIsSearching(true)
    searchTimerRef.current = setTimeout(async () => {
      try {
        const result = await searchCustomersForPosAction(trimmed)
        if (requestId !== searchRequestRef.current) return
        if ('error' in result) {
          setSearchError(result.error)
          setResults([])
          return
        }
        setResults(result.customers)
      } catch {
        if (requestId === searchRequestRef.current) {
          setSearchError('No se pudieron buscar clientes.')
          setResults([])
        }
      } finally {
        if (requestId === searchRequestRef.current) setIsSearching(false)
      }
    }, 250)
  }

  const selectCustomer = (customer: CustomerSnapshot) => {
    resetSearch()
    setShowCreate(false)
    setCreateError(null)
    onSelectCustomer(customer)
  }

  const handleClearSelected = () => {
    if (disabled) return
    onSelectCustomer(null)
  }

  const openCreateForm = () => {
    const trimmed = query.trim()
    const digits = trimmed.replace(/\D/g, '')
    if (/[a-zA-Z]/.test(trimmed)) setCreateName(trimmed)
    if (digits.length === 10) setCreatePhone(digits)
    setCreateError(null)
    setShowCreate(true)
  }

  const handleQuickCreate = async () => {
    if (isCreating) return
    setCreateError(null)
    setIsCreating(true)
    try {
      const result = await quickCreateCustomerAction({
        name: createName,
        phone: createPhone,
      })
      if ('error' in result) {
        setCreateError(result.error)
        return
      }
      selectCustomer(result.customer)
      setCreateName('')
      setCreatePhone('')
    } catch {
      setCreateError('No se pudo crear el cliente. Revisa tu conexión.')
    } finally {
      setIsCreating(false)
    }
  }

  if (selectedCustomer) {
    const progress = calculateLoyaltyProgress({
      loyaltyType: loyalty.loyaltyType,
      target: loyalty.loyaltyTarget,
      stampsCount: selectedCustomer.stampsCount,
      pointsBalance: selectedCustomer.pointsBalance,
    })
    const rewardSummary = getRewardSummary({
      loyaltyType: loyalty.loyaltyType,
      rewardDescription: loyalty.loyaltyRewardDescription,
      rewardDiscount: loyalty.loyaltyRewardDiscount,
    })

    return (
      <div className="rounded-2xl border border-gray-200 bg-gray-50 p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-wide text-gray-400">
              Cliente de lealtad
            </p>
            <p className="truncate text-sm font-extrabold text-gray-900">
              {selectedCustomer.name}
            </p>
            <p className="text-[11px] font-medium text-gray-500">
              {selectedCustomer.phone}
            </p>
          </div>
          <button
            type="button"
            onClick={handleClearSelected}
            disabled={disabled}
            aria-label="Quitar cliente"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-gray-500 hover:bg-gray-200 disabled:opacity-40 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-2.5 rounded-xl border border-gray-200 bg-white p-2.5">
          <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-gray-700">
            <span>Progreso</span>
            <span className="font-extrabold text-gray-900">
              {Math.min(progress.current, progress.target)} /{' '}
              {progress.target}{' '}
              {loyaltyUnitLabel(loyalty.loyaltyType, progress.target)}
            </span>
          </div>
          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-gray-100">
            <div
              className="h-full rounded-full transition-all"
              style={{
                width: `${Math.round(progress.ratio * 100)}%`,
                backgroundColor: primaryColor,
              }}
            />
          </div>

          {progress.isRewardReady ? (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-900">
                <Gift className="h-3 w-3" aria-hidden="true" />
                ¡Recompensa disponible!
              </span>
              <span className="text-[10px] font-medium text-gray-500">
                {rewardSummary}
              </span>
            </div>
          ) : (
            <p className="mt-1.5 text-[10px] font-medium text-gray-500">
              Faltan {progress.remaining}{' '}
              {loyaltyUnitLabel(progress.type, progress.remaining)} para{' '}
              {rewardSummary.toLowerCase()}.
            </p>
          )}
        </div>

        {progress.isRewardReady && (
          <div className="mt-2.5 rounded-xl border border-amber-200 bg-amber-50/70 p-2.5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold text-amber-950">
                  Canjear recompensa en este cobro
                </p>
                {loyalty.loyaltyRewardDiscount > 0 && redeemReward && (
                  <p className="mt-0.5 text-[10px] font-semibold text-amber-800">
                    Descuento a aplicar: -$
                    {loyalty.loyaltyRewardDiscount.toLocaleString('es-MX')}
                  </p>
                )}
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={redeemReward}
                aria-label="Canjear recompensa en este cobro"
                disabled={disabled}
                onClick={() => onRedeemChange(!redeemReward)}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:opacity-40 cursor-pointer ${
                  redeemReward ? 'bg-amber-500' : 'bg-gray-300'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    redeemReward ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="rounded-2xl border border-gray-200 bg-gray-50 p-3">
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor="customer-quick-search"
          className="text-[11px] font-bold text-gray-700"
        >
          Cliente (lealtad)
        </label>
        <button
          type="button"
          onClick={openCreateForm}
          disabled={disabled}
          className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-2 py-1 text-[10px] font-bold text-gray-700 hover:bg-gray-100 disabled:opacity-40 cursor-pointer"
        >
          <UserPlus className="h-3 w-3" aria-hidden="true" />
          Nuevo cliente
        </button>
      </div>

      <div className="relative mt-1.5">
        <Search
          className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400"
          aria-hidden="true"
        />
        <input
          id="customer-quick-search"
          type="search"
          value={query}
          onChange={(event) => {
            const next = event.target.value
            setQuery(next)
            runSearch(next)
          }}
          placeholder="Buscar por teléfono o nombre..."
          disabled={disabled}
          className="h-9 w-full rounded-xl border border-gray-300 bg-white pl-8 pr-3 text-xs text-gray-900 placeholder:text-gray-400 focus:border-gray-900 focus:outline-none disabled:opacity-50"
        />
      </div>

      {searchError && (
        <p className="mt-1.5 text-[11px] font-medium text-red-600">
          {searchError}
        </p>
      )}

      {isSearching && (
        <p className="mt-1.5 text-[11px] font-medium text-gray-500">
          Buscando clientes...
        </p>
      )}

      {!isSearching && query.trim() && results.length > 0 && (
        <div className="mt-1.5 flex max-h-44 flex-col gap-1 overflow-y-auto rounded-xl border border-gray-200 bg-white p-1">
          {results.map((customer) => {
            const progress = calculateLoyaltyProgress({
              loyaltyType: loyalty.loyaltyType,
              target: loyalty.loyaltyTarget,
              stampsCount: customer.stampsCount,
              pointsBalance: customer.pointsBalance,
            })
            return (
              <button
                key={customer.id}
                type="button"
                onClick={() => selectCustomer(customer)}
                className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-gray-100 cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-gray-900">
                    {customer.name}
                  </p>
                  <p className="text-[10px] font-medium text-gray-500">
                    {customer.phone}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-[10px] font-bold text-gray-700">
                    {Math.min(progress.current, progress.target)} /{' '}
                    {progress.target}
                  </p>
                  {progress.isRewardReady && (
                    <span className="mt-0.5 inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[9px] font-extrabold text-amber-900">
                      <Gift className="h-2.5 w-2.5" aria-hidden="true" />
                      Recompensa
                    </span>
                  )}
                </div>
              </button>
            )
          })}
        </div>
      )}

      {!isSearching && query.trim() && results.length === 0 && !searchError && (
        <p className="mt-1.5 text-[11px] font-medium text-gray-500">
          Sin coincidencias. Puedes crear al cliente rápido.
        </p>
      )}

      {showCreate && (
        <form
          onSubmit={(event) => {
            event.preventDefault()
            void handleQuickCreate()
          }}
          className="mt-2.5 flex flex-col gap-2 rounded-xl border border-gray-200 bg-white p-2.5"
        >
          <p className="text-[11px] font-bold text-gray-800">
            Alta rápida de cliente
          </p>
          <input
            type="text"
            value={createName}
            onChange={(event) => setCreateName(event.target.value)}
            placeholder="Nombre *"
            disabled={isCreating || disabled}
            className="h-9 w-full rounded-lg border border-gray-300 px-2.5 text-xs text-gray-900 placeholder:text-gray-400"
          />
          <input
            type="tel"
            inputMode="tel"
            value={createPhone}
            onChange={(event) => setCreatePhone(event.target.value)}
            placeholder="Teléfono a 10 dígitos *"
            disabled={isCreating || disabled}
            className="h-9 w-full rounded-lg border border-gray-300 px-2.5 text-xs text-gray-900 placeholder:text-gray-400"
          />
          {createError && (
            <p className="text-[11px] font-medium text-red-600">
              {createError}
            </p>
          )}
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={isCreating || disabled}
              className="h-8 flex-1 rounded-lg bg-gray-900 px-2 text-[11px] font-bold text-white hover:bg-gray-800 disabled:opacity-40 cursor-pointer"
            >
              {isCreating ? 'Creando...' : 'Crear y seleccionar'}
            </button>
            <button
              type="button"
              onClick={() => {
                setShowCreate(false)
                setCreateError(null)
              }}
              disabled={isCreating}
              className="h-8 rounded-lg border border-gray-200 px-2.5 text-[11px] font-semibold text-gray-600 hover:bg-gray-50 cursor-pointer"
            >
              Cancelar
            </button>
          </div>
        </form>
      )}
    </div>
  )
}
