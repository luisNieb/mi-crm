'use client'

interface ChipProps {
  label: string
  active?: boolean
  strikethrough?: boolean
  onClick?: () => void
  size?: 'sm' | 'md'
  theme?: 'light' | 'dark'
}

export function Chip({
  label,
  active = false,
  strikethrough = false,
  onClick,
  size = 'md',
  theme = 'light',
}: ChipProps) {
  const sizeClass = size === 'sm' ? 'h-8 px-2.5 text-xs' : 'h-10 px-3.5 text-sm'
  const isDark = theme === 'dark'

  return (
    <button
      type="button"
      onClick={onClick}
      style={
        active
          ? {
              backgroundColor: 'var(--brand-primary, #0f172a)',
              color: 'var(--brand-primary-fg, #ffffff)',
            }
          : undefined
      }
      className={`inline-flex max-w-full items-center justify-center rounded-lg border font-medium transition-all active:scale-95 cursor-pointer select-none ${sizeClass} ${
        active
          ? 'border-transparent'
          : strikethrough
            ? isDark
              ? 'border-slate-700 bg-slate-800 text-slate-500 line-through'
              : 'border-gray-200 bg-gray-100 text-gray-400 line-through'
            : isDark
              ? 'border-slate-600 bg-slate-800 text-slate-100 hover:border-slate-400'
              : 'border-gray-300 bg-white text-gray-800 hover:border-gray-400'
      }`}
    >
      <span className="truncate">{label}</span>
    </button>
  )
}