import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'

const ENCRYPTED_SECRET_PREFIX = 'enc:v1:'
const ALGORITHM = 'aes-256-gcm'
const KEY_LENGTH_BYTES = 32
const IV_LENGTH_BYTES = 12
const AUTH_TAG_LENGTH_BYTES = 16
const HEX_KEY_PATTERN = /^[0-9a-f]{64}$/i

function parseEncryptionKey(rawKey?: string | null): Buffer {
  const candidate = (rawKey ?? process.env.WHATSAPP_TOKEN_ENCRYPTION_KEY)?.trim()
  if (!candidate) {
    throw new Error('WHATSAPP_TOKEN_ENCRYPTION_KEY is not configured.')
  }

  if (HEX_KEY_PATTERN.test(candidate)) {
    return Buffer.from(candidate, 'hex')
  }

  const base64Buf = Buffer.from(candidate, 'base64')
  if (base64Buf.length === KEY_LENGTH_BYTES) {
    return base64Buf
  }

  throw new Error(
    'WHATSAPP_TOKEN_ENCRYPTION_KEY must be a 32-byte hex (64 chars) or base64 key.'
  )
}

/**
 * Encrypts a sensitive string using AES-256-GCM with a random 12-byte IV.
 * Output format: `enc:v1:<iv_base64>:<tag_base64>:<ciphertext_base64>`.
 */
export function encryptSecret(
  plaintext: string,
  overrideKey?: string | null
): string {
  const trimmed = plaintext.trim()
  if (!trimmed) {
    throw new Error('Cannot encrypt an empty secret.')
  }

  const key = parseEncryptionKey(overrideKey)
  const iv = randomBytes(IV_LENGTH_BYTES)
  const cipher = createCipheriv(ALGORITHM, key, iv)
  const ciphertext = Buffer.concat([
    cipher.update(trimmed, 'utf8'),
    cipher.final(),
  ])
  const tag = cipher.getAuthTag()

  return `${ENCRYPTED_SECRET_PREFIX}${iv.toString('base64')}:${tag.toString('base64')}:${ciphertext.toString('base64')}`
}

/**
 * Decrypts an `enc:v1:...` payload encrypted by `encryptSecret`.
 * Legacy plaintext values without the `enc:v1:` prefix are returned as-is to
 * keep existing configurations working during migration.
 */
export function decryptSecret(
  storedValue: string,
  overrideKey?: string | null
): string {
  const trimmed = storedValue.trim()
  if (!trimmed) return ''

  if (!trimmed.startsWith(ENCRYPTED_SECRET_PREFIX)) {
    return trimmed
  }

  const payload = trimmed.slice(ENCRYPTED_SECRET_PREFIX.length)
  const parts = payload.split(':')
  if (parts.length !== 3 || parts.some((part) => !part)) {
    throw new Error('Malformed encrypted secret format.')
  }

  const [ivB64, tagB64, ciphertextB64] = parts
  const iv = Buffer.from(ivB64, 'base64')
  const tag = Buffer.from(tagB64, 'base64')
  const ciphertext = Buffer.from(ciphertextB64, 'base64')

  if (
    iv.length !== IV_LENGTH_BYTES ||
    tag.length !== AUTH_TAG_LENGTH_BYTES ||
    ciphertext.length === 0
  ) {
    throw new Error('Invalid encrypted secret payload.')
  }

  const key = parseEncryptionKey(overrideKey)
  const decipher = createDecipheriv(ALGORITHM, key, iv)
  decipher.setAuthTag(tag)

  return Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]).toString('utf8')
}
