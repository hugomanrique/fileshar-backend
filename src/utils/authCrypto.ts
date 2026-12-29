import crypto from 'crypto'

const SCRYPT_KEYLEN = 64
const DEFAULT_JWT_SECRET = 'fileshar-dev-jwt-secret-change-in-env'

function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET?.trim()
  if (!secret) {
    return DEFAULT_JWT_SECRET
  }
  return secret
}

function getJwtExpiresSeconds(): number {
  const hours = Number(process.env.JWT_EXPIRES_HOURS)
  if (!isNaN(hours) && hours > 0) {
    return Math.floor(hours * 3600)
  }
  return 24 * 3600 // 24 horas por defecto
}

export async function hashPassword(plainPassword: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex')
  const derivedKey = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(plainPassword, salt, SCRYPT_KEYLEN, (err, key) => {
      if (err) reject(err)
      else resolve(key)
    })
  })
  return `scrypt:${salt}:${derivedKey.toString('hex')}`
}

export async function verifyPassword(plainPassword: string, storedHash: string): Promise<boolean> {
  try {
    const parts = storedHash.split(':')
    if (parts.length !== 3 || parts[0] !== 'scrypt') return false
    const [, salt, hashHex] = parts
    const storedBuf = Buffer.from(hashHex, 'hex')
    const derivedKey = await new Promise<Buffer>((resolve, reject) => {
      crypto.scrypt(plainPassword, salt, storedBuf.length, (err, key) => {
        if (err) reject(err)
        else resolve(key)
      })
    })
    if (storedBuf.length !== derivedKey.length) return false
    return crypto.timingSafeEqual(storedBuf, derivedKey)
  } catch {
    return false
  }
}

function base64UrlEncode(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input
  return buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_')
}

function base64UrlDecode(input: string): Buffer {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/')
  const padLength = (4 - (normalized.length % 4)) % 4
  return Buffer.from(normalized + '='.repeat(padLength), 'base64')
}

export interface JwtPayload {
  sub: string
  username: string
  iat: number
  exp: number
}

export function signJwt(userId: string, username: string): { token: string; expiresInSeconds: number } {
  const now = Math.floor(Date.now() / 1000)
  const expiresInSeconds = getJwtExpiresSeconds()
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
  const payload: JwtPayload = {
    sub: userId,
    username,
    iat: now,
    exp: now + expiresInSeconds,
  }
  const encodedPayload = base64UrlEncode(JSON.stringify(payload))
  const signingInput = `${header}.${encodedPayload}`
  const signature = crypto.createHmac('sha256', getJwtSecret()).update(signingInput).digest()
  const encodedSig = base64UrlEncode(signature)

  return {
    token: `${signingInput}.${encodedSig}`,
    expiresInSeconds,
  }
}

export function verifyJwt(token: string): JwtPayload | null {
  try {
    const parts = token.split('.')
    if (parts.length !== 3) return null
    const [headerB64, payloadB64, sigB64] = parts
    const signingInput = `${headerB64}.${payloadB64}`
    const expectedSig = crypto.createHmac('sha256', getJwtSecret()).update(signingInput).digest()
    const actualSig = base64UrlDecode(sigB64)

    if (expectedSig.length !== actualSig.length) return null
    if (!crypto.timingSafeEqual(expectedSig, actualSig)) return null

    const payload = JSON.parse(base64UrlDecode(payloadB64).toString('utf8')) as JwtPayload
    const now = Math.floor(Date.now() / 1000)
    if (!payload.sub || typeof payload.exp !== 'number' || payload.exp <= now) {
      return null
    }

    return payload
  } catch {
    return null
  }
}
