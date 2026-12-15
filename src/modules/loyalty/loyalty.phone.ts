/**
 * Normaliza teléfonos mexicanos a 10 dígitos.
 * Acepta formatos con lada país (52 / 521) y caracteres no numéricos.
 */
export function normalizePhone(raw: string): string {
  const digits = (raw ?? '').replace(/\D/g, '')

  if (digits.length === 13 && digits.startsWith('521')) {
    return digits.slice(3)
  }
  if (digits.length === 12 && digits.startsWith('52')) {
    return digits.slice(2)
  }
  if (digits.length === 11 && digits.startsWith('1')) {
    return digits.slice(1)
  }

  return digits
}

export function isValidPhone(phone: string): boolean {
  return /^\d{10}$/.test(phone)
}

export function formatPhone(phone: string): string {
  const digits = normalizePhone(phone)
  if (digits.length !== 10) return phone
  return `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`
}

export interface ParsedDeliveryAddress {
  streetName: string
  exteriorNumber: string
  deliveryCity: string
}

/**
 * Separa una dirección guardada (texto libre) en los campos del checkout.
 * Ej. "Av. Juárez #123, Morelia, Michoacán" -> calle "Av. Juárez",
 * número "123", ciudad "Morelia, Michoacán".
 */
export function splitDeliveryAddressForCheckout(
  address: string
): ParsedDeliveryAddress {
  const trimmed = address.trim()
  if (!trimmed) {
    return { streetName: '', exteriorNumber: '', deliveryCity: '' }
  }

  const parts = trimmed
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
  const streetPart = parts[0] ?? trimmed
  const cityPart = parts.slice(1).join(', ')

  let streetName = streetPart
  let exteriorNumber = 'S/N'

  const hashMatch = streetPart.match(
    /^(.*?)\s*(?:#|\bno\.?\s*|\bn[uú]m\.?\s*|\bnum\.?\s*)\s*([A-Za-z0-9-]+)$/i
  )
  if (hashMatch && hashMatch[1]?.trim()) {
    streetName = hashMatch[1].trim()
    exteriorNumber = hashMatch[2].trim()
  } else {
    const trailingNumber = streetPart.match(
      /^(.*?)\s+(\d+[A-Za-z]?(?:-\d+[A-Za-z]?)?)$/
    )
    if (trailingNumber && trailingNumber[1]?.trim()) {
      streetName = trailingNumber[1].trim()
      exteriorNumber = trailingNumber[2].trim()
    }
  }

  return {
    streetName,
    exteriorNumber,
    deliveryCity: cityPart,
  }
}
