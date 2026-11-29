import type { TokenClaims } from '../types';

const DEV_FALLBACK_SECRET = 'ai-study-room-local-dev-secret-change-in-prod';

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((input.length + 3) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export function generateSalt(length = 16): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return toBase64Url(bytes);
}

export async function hashPasskey(passkey: string, salt: string): Promise<string> {
  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(passkey),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: encoder.encode(salt),
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return toBase64Url(new Uint8Array(bits));
}

export async function verifyPasskey(passkey: string, salt: string, expectedHash: string): Promise<boolean> {
  const actualHash = await hashPasskey(passkey, salt);
  return timingSafeEqual(actualHash, expectedHash);
}

export function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function getHmacKey(secret: string): Promise<CryptoKey> {
  const encoder = new TextEncoder();
  return crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

export async function signSessionToken(
  claims: Omit<TokenClaims, 'iat' | 'exp'>,
  secret?: string,
  ttlSeconds = 60 * 60 * 24 * 7
): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const fullClaims: TokenClaims = {
    ...claims,
    iat: now,
    exp: now + ttlSeconds,
  };
  const payload = toBase64Url(new TextEncoder().encode(JSON.stringify(fullClaims)));
  const key = await getHmacKey(secret || DEV_FALLBACK_SECRET);
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload));
  return `${payload}.${toBase64Url(new Uint8Array(signature))}`;
}

export async function verifySessionToken(
  token: string,
  secret?: string
): Promise<TokenClaims | null> {
  const parts = token.split('.');
  if (parts.length !== 2) {
    return null;
  }
  const [payload, sig] = parts;
  const key = await getHmacKey(secret || DEV_FALLBACK_SECRET);
  const isValid = await crypto.subtle.verify(
    'HMAC',
    key,
    fromBase64Url(sig),
    new TextEncoder().encode(payload)
  );
  if (!isValid) {
    return null;
  }
  try {
    const claims = JSON.parse(new TextDecoder().decode(fromBase64Url(payload))) as TokenClaims;
    const now = Math.floor(Date.now() / 1000);
    if (!claims.participantId || !claims.roomId || claims.exp < now) {
      return null;
    }
    return claims;
  } catch {
    return null;
  }
}

export function generateRoomId(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}

export function generatePasskey(): string {
  const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}

