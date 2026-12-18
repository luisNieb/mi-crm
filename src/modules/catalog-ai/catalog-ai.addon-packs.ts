export const ASSISTANT_MESSAGE_ADDON_PACKS = [500, 1000] as const

export type AssistantMessageAddonPack =
  (typeof ASSISTANT_MESSAGE_ADDON_PACKS)[number]

/**
 * Type guard validating that a numeric top-up amount matches one of the
 * supported AI message add-on packs.
 */
export function isAllowedAssistantAddonPack(
  value: number
): value is AssistantMessageAddonPack {
  return (ASSISTANT_MESSAGE_ADDON_PACKS as readonly number[]).includes(value)
}
