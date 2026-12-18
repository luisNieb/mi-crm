'use client'

import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { Info } from 'lucide-react'

interface ReportInfoTooltipProps {
  label: string
  text: string
  className?: string
}

interface PopoverCoords {
  left: number
  top: number
  width: number
  placement: 'top' | 'bottom'
}

const VIEWPORT_MARGIN = 12
const POPOVER_MAX_WIDTH = 272
const ESTIMATED_POPOVER_HEIGHT = 120

function computePopoverCoords(trigger: HTMLElement): PopoverCoords {
  const rect = trigger.getBoundingClientRect()
  const viewportWidth = window.innerWidth
  const viewportHeight = window.innerHeight

  const width = Math.min(POPOVER_MAX_WIDTH, viewportWidth - VIEWPORT_MARGIN * 2)
  const centeredLeft = rect.left + rect.width / 2 - width / 2
  const left = Math.max(
    VIEWPORT_MARGIN,
    Math.min(centeredLeft, viewportWidth - width - VIEWPORT_MARGIN)
  )

  const spaceBelow = viewportHeight - rect.bottom - VIEWPORT_MARGIN
  const spaceAbove = rect.top - VIEWPORT_MARGIN
  const placement: 'top' | 'bottom' =
    spaceBelow < ESTIMATED_POPOVER_HEIGHT && spaceAbove > spaceBelow
      ? 'top'
      : 'bottom'

  const top =
    placement === 'bottom'
      ? Math.min(rect.bottom + 8, viewportHeight - VIEWPORT_MARGIN)
      : Math.max(VIEWPORT_MARGIN, rect.top - 8)

  return { left, top, width, placement }
}

export function ReportInfoTooltip({
  label,
  text,
  className = '',
}: ReportInfoTooltipProps) {
  const tooltipId = useId()
  const containerRef = useRef<HTMLSpanElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const popoverRef = useRef<HTMLDivElement>(null)

  const [isPinned, setIsPinned] = useState(false)
  const [isHovered, setIsHovered] = useState(false)
  const [isFocused, setIsFocused] = useState(false)
  const [coords, setCoords] = useState<PopoverCoords | null>(null)

  const isOpen = isPinned || isHovered || isFocused

  const refreshCoords = useCallback(() => {
    if (!buttonRef.current) return
    setCoords(computePopoverCoords(buttonRef.current))
  }, [])

  const closeAll = useCallback(() => {
    setIsPinned(false)
    setIsHovered(false)
    setIsFocused(false)
  }, [])

  useEffect(() => {
    if (!isOpen) return

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null
      if (!target) return
      if (
        containerRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return
      }
      closeAll()
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeAll()
        buttonRef.current?.focus()
      }
    }

    const handleViewportChange = () => {
      refreshCoords()
    }

    document.addEventListener('pointerdown', handlePointerDown)
    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('scroll', handleViewportChange, true)
    window.addEventListener('resize', handleViewportChange)

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('scroll', handleViewportChange, true)
      window.removeEventListener('resize', handleViewportChange)
    }
  }, [isOpen, closeAll, refreshCoords])

  const handleMouseEnter = () => {
    if (
      typeof window !== 'undefined' &&
      !window.matchMedia('(hover: hover) and (pointer: fine)').matches
    ) {
      return
    }
    refreshCoords()
    setIsHovered(true)
  }

  const handleMouseLeave = () => {
    setIsHovered(false)
  }

  const handleFocus = (event: React.FocusEvent<HTMLButtonElement>) => {
    if (!event.currentTarget.matches(':focus-visible')) return
    refreshCoords()
    setIsFocused(true)
  }

  const handleBlur = () => {
    setIsFocused(false)
  }

  const handleClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation()
    refreshCoords()
    setIsPinned((prev) => {
      const next = !prev
      if (!next) {
        setIsHovered(false)
        setIsFocused(false)
      }
      return next
    })
  }

  return (
    <span
      ref={containerRef}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      className={`relative inline-flex shrink-0 items-center align-middle ${className}`}
    >
      <button
        ref={buttonRef}
        type="button"
        aria-label={`Información sobre ${label}`}
        aria-expanded={isOpen}
        aria-controls={isOpen ? tooltipId : undefined}
        aria-describedby={isOpen ? tooltipId : undefined}
        onFocus={handleFocus}
        onBlur={handleBlur}
        onClick={handleClick}
        className={`inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 ${
          isOpen
            ? 'bg-slate-900 text-white'
            : 'text-gray-400 hover:bg-gray-100 hover:text-gray-700'
        }`}
      >
        <Info className="h-3.5 w-3.5" aria-hidden />
      </button>

      {isOpen && coords && (
        <div
          ref={popoverRef}
          id={tooltipId}
          role="tooltip"
          style={{
            left: coords.left,
            top: coords.top,
            width: coords.width,
            transform:
              coords.placement === 'top' ? 'translateY(-100%)' : undefined,
          }}
          className="fixed z-50 rounded-xl border border-slate-200 bg-slate-900 px-3 py-2 text-left text-[11px] font-medium leading-relaxed text-white shadow-lg"
        >
          <p className="font-bold text-emerald-300">{label}</p>
          <p className="mt-0.5 text-slate-100">{text}</p>
        </div>
      )}
    </span>
  )
}
