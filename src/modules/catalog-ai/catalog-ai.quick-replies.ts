export const DEFAULT_QUICK_REPLY_CHIPS = [
  '¿Qué horarios tienen?',
  '¿Hacen envíos?',
  '¿Qué está en promo?',
  'Recomiéndame algo popular',
] as const

export const MAX_QUICK_REPLY_CHIPS = 4
export const MAX_QUICK_REPLY_CHIP_LENGTH = 45

/**
 * Normalizes a list of custom quick-reply chips by trimming whitespace,
 * clamping each entry to `MAX_QUICK_REPLY_CHIP_LENGTH`, dropping empty items,
 * deduplicating in first-seen order, and capping at `MAX_QUICK_REPLY_CHIPS`.
 */
export function normalizeQuickReplyChips(
  chips?: ReadonlyArray<string | null | undefined> | null
): string[] {
  if (!chips || chips.length === 0) return []

  const normalized: string[] = []
  const seen = new Set<string>()

  for (const raw of chips) {
    if (typeof raw !== 'string') continue
    const trimmed = raw.trim().slice(0, MAX_QUICK_REPLY_CHIP_LENGTH).trim()
    if (!trimmed || seen.has(trimmed)) continue

    seen.add(trimmed)
    normalized.push(trimmed)

    if (normalized.length >= MAX_QUICK_REPLY_CHIPS) {
      break
    }
  }

  return normalized
}

/**
 * Resolves the effective quick-reply chips for the public chat widget,
 * falling back to `DEFAULT_QUICK_REPLY_CHIPS` when no custom chips remain.
 */
export function resolveQuickReplyChips(chips?: string[] | null): string[] {
  const normalized = normalizeQuickReplyChips(chips)
  return normalized.length > 0 ? normalized : [...DEFAULT_QUICK_REPLY_CHIPS]
}
