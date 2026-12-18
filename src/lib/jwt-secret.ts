export const MIN_PROD_JWT_SECRET_LENGTH = 32

const DEV_ONLY_JWT_SECRET = 'dev-only-insecure-catalogo-secret-not-for-prod'

/**
 * Resolves the HMAC signing key for session JWTs.
 * In production, fails closed unless `JWT_SECRET` is configured and >= 32 chars.
 */
export function getJwtSecretKey(): Uint8Array {
  const raw = process.env.JWT_SECRET?.trim() ?? ''

  if (process.env.NODE_ENV === 'production') {
    if (!raw || raw.length < MIN_PROD_JWT_SECRET_LENGTH) {
      throw new Error(
        `JWT_SECRET must be set and at least ${MIN_PROD_JWT_SECRET_LENGTH} characters long in production.`
      )
    }
    return new TextEncoder().encode(raw)
  }

  return new TextEncoder().encode(raw || DEV_ONLY_JWT_SECRET)
}
