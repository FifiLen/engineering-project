/**
 * Tokeny dostępu do pomiarów (ADR 0077): HS256 w formacie `JwtCodec` z `apps/api/src/auth/crypto/jwt.ts`
 * (`sub`, `typ`, `sid`, `iat`, `exp`) podpisane tym samym kluczem co API. Sesja `sid` istnieje w bazie
 * pomiarowej (`load:prepare`), więc strażnik dostępu działa jak przy zwykłym logowaniu.
 */
import { createHmac } from 'node:crypto';

/** Wartość deweloperska z `apps/api/src/config.ts`, gdy `JWT_SECRET` w `.env` jest pusty. */
const DEV_JWT_SECRET = 'dev-only-jwt-secret-not-for-production-use';
const HEADER = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
/** Token dostępu żyje 15 min (`SESSION_POLICY`); pomiary odnawiają go co 10 min. */
export const TOKEN_TTL_SECONDS = 15 * 60;

const secret = (): string => process.env.JWT_SECRET || DEV_JWT_SECRET;

export function signToken(claims: { sub: string; typ: 'customer' | 'staff'; sid: string }, now = new Date()): string {
  const iat = Math.floor(now.getTime() / 1000);
  const payload = Buffer.from(JSON.stringify({ ...claims, iat, exp: iat + TOKEN_TTL_SECONDS })).toString('base64url');
  const signature = createHmac('sha256', secret()).update(`${HEADER}.${payload}`).digest('base64url');
  return `${HEADER}.${payload}.${signature}`;
}
