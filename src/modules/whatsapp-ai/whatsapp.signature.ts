import { createHmac, timingSafeEqual } from 'node:crypto'

const SIGNATURE_PREFIX = 'sha256='
const SHA256_HEX_REGEX = /^[0-9a-f]{64}$/i

export type WebhookSignatureResult =
  | { valid: true }
  | { valid: false; status: 401; error: string }

/**
 * Verifies Meta's `X-Hub-Signature-256: sha256=<hex>` header against the raw
 * request body using constant-time comparison (`crypto.timingSafeEqual`).
 */
export function verifyWhatsappWebhookSignature(params: {
  rawBody: string
  signatureHeader: string | null | undefined
  appSecret: string | undefined | null
}): WebhookSignatureResult {
  const secret = params.appSecret?.trim() ?? ''
  if (!secret) {
    return {
      valid: false,
      status: 401,
      error: 'Webhook app secret is not configured.',
    }
  }

  const header = params.signatureHeader?.trim() ?? ''
  if (!header.startsWith(SIGNATURE_PREFIX)) {
    return {
      valid: false,
      status: 401,
      error: 'Missing or invalid webhook signature.',
    }
  }

  const providedHex = header.slice(SIGNATURE_PREFIX.length)
  if (!SHA256_HEX_REGEX.test(providedHex)) {
    return {
      valid: false,
      status: 401,
      error: 'Malformed webhook signature.',
    }
  }

  const expectedHex = createHmac('sha256', secret)
    .update(params.rawBody, 'utf8')
    .digest('hex')

  const providedBuf = Buffer.from(providedHex.toLowerCase(), 'hex')
  const expectedBuf = Buffer.from(expectedHex, 'hex')

  if (
    providedBuf.length !== expectedBuf.length ||
    !timingSafeEqual(providedBuf, expectedBuf)
  ) {
    return {
      valid: false,
      status: 401,
      error: 'Invalid webhook signature.',
    }
  }

  return { valid: true }
}
