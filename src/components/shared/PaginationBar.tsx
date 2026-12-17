'use client'

import { ChevronLeft, ChevronRight } from 'lucide-react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'

interface PaginationBarProps {
  page: number
  pageSize: number
  totalItems: number
  /** Cuando se usa con fetching en cliente, el padre controla la página. */
  onPageChange?: (page: number) => void
  className?: string
}

export function PaginationBar({
  page,
  pageSize,
  totalItems,
  onPageChange,
  className = '',
}: PaginationBarProps) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  const safePageSize = Math.max(1, pageSize)
  const totalPages = Math.max(1, Math.ceil(totalItems / safePageSize))
  const currentPage = Math.min(Math.max(1, page), totalPages)
  const from = totalItems === 0 ? 0 : (currentPage - 1) * safePageSize + 1
  const to = totalItems === 0 ? 0 : Math.min(totalItems, currentPage * safePageSize)
  const canGoPrevious = currentPage > 1
  const canGoNext = currentPage < totalPages

  if (totalItems <= 0) return null

  const goToPage = (nextPage: number) => {
    const clamped = Math.min(Math.max(1, nextPage), totalPages)
    if (clamped === currentPage) return

    if (onPageChange) {
      onPageChange(clamped)
      return
    }

    const params = new URLSearchParams(searchParams.toString())
    if (clamped <= 1) {
      params.delete('page')
    } else {
      params.set('page', String(clamped))
    }

    const query = params.toString()
    router.push(query ? `${pathname}?${query}` : pathname, { scroll: false })
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }

  return (
    <nav
      aria-label="Paginación"
      className={`flex flex-col items-stretch gap-2.5 rounded-2xl border border-gray-200 bg-white px-3 py-3 shadow-2xs sm:flex-row sm:items-center sm:justify-between ${className}`}
    >
      <p
        aria-live="polite"
        className="text-center text-xs font-semibold text-gray-500 sm:text-left sm:text-sm"
      >
        Mostrando{' '}
        <span className="font-extrabold text-gray-900">
          {from}–{to}
        </span>{' '}
        de <span className="font-extrabold text-gray-900">{totalItems}</span>
      </p>

      <div className="flex items-center justify-between gap-2 sm:justify-end">
        <button
          type="button"
          onClick={() => goToPage(currentPage - 1)}
          disabled={!canGoPrevious}
          aria-label="Página anterior"
          className="inline-flex h-11 min-w-24 cursor-pointer items-center justify-center gap-1 rounded-xl border border-gray-300 bg-white px-3 text-xs font-bold text-gray-700 transition-colors hover:bg-gray-50 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-40 sm:text-sm"
        >
          <ChevronLeft className="h-4 w-4 shrink-0" aria-hidden />
          <span>Anterior</span>
        </button>

        <span className="min-w-0 text-center text-xs font-bold text-gray-600 sm:text-sm">
          Página {currentPage} de {totalPages}
        </span>

        <button
          type="button"
          onClick={() => goToPage(currentPage + 1)}
          disabled={!canGoNext}
          aria-label="Página siguiente"
          className="inline-flex h-11 min-w-24 cursor-pointer items-center justify-center gap-1 rounded-xl border border-gray-300 bg-white px-3 text-xs font-bold text-gray-700 transition-colors hover:bg-gray-50 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-40 sm:text-sm"
        >
          <span>Siguiente</span>
          <ChevronRight className="h-4 w-4 shrink-0" aria-hidden />
        </button>
      </div>
    </nav>
  )
}
