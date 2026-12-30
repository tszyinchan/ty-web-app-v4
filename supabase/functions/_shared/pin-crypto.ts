import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';

export const RECORD_ACTIVE = 1;
export const ADMIN_ROLE = 900;
export const SUPER_ADMIN_ROLE = 998;
export const FILELINK_SCOPE = 'filelink';
export const MAX_PIN_ATTEMPTS = 5;
export const PIN_SESSION_TTL_SECONDS = 3 * 60 * 60;

const PBKDF2_ITERATIONS = 100_000;
const TOKEN_DOMAIN_SEPARATOR = 'jaxfr-filelink-pin-v1';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export interface PinTokenPayload {
  did: string;
  uid: string;
  ver: number;
  scp: string;
  iat: number;
  exp: number;
}

export function isValidPin(pin: string): boolean {
  return /^\d{6}$/.test(pin);
}

export function isValidDeviceKey(key: string): boolean {
  return /^[A-Za-z0-9_-]{32,128}$/.test(key);
}

export function asTrimmedString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

export function bearerToken(header: string | null): string {
  if (!header) return '';
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match?.[1]?.trim() ?? '';
}

export function canManageTarget(actorRole: number, targetRole: number): boolean {
  if (actorRole >= SUPER_ADMIN_ROLE) return true;
  if (actorRole >= ADMIN_ROLE) return targetRole < SUPER_ADMIN_ROLE;
  return false;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex: string): Uint8Array | null {
  if (!hex || hex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(hex)) {
    return null;
  }
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) {
    binary += String.fromCharCode(b);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(input: string): Uint8Array | null {
  if (!input || !/^[A-Za-z0-9_-]+$/.test(input)) return null;
  const padded = input + '='.repeat((4 - (input.length % 4)) % 4);
  const base64 = padded.replace(/-/g, '+').replace(/_/g, '/');
  try {
    const binary = atob(base64);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      out[i] = binary.charCodeAt(i);
    }
    return out;
  } catch {
    return null;
  }
}

function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(value));
  return bytesToHex(new Uint8Array(digest));
}

export function generateDeviceKey(): string {
  const random = new Uint8Array(32);
  crypto.getRandomValues(random);
  return bytesToBase64Url(random);
}

async function derivePbkdf2(
  pin: string,
  salt: Uint8Array,
  iterations: number,
): Promise<Uint8Array> {
  const baseKey = await crypto.subtle.importKey(
    'raw',
    encoder.encode(pin),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      hash: 'SHA-256',
      salt: toArrayBuffer(salt),
      iterations,
    },
    baseKey,
    256,
  );
  return new Uint8Array(bits);
}

export async function hashPin(pin: string): Promise<string> {
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  const derived = await derivePbkdf2(pin, salt, PBKDF2_ITERATIONS);
  return `pbkdf2_sha256$${PBKDF2_ITERATIONS}$${bytesToHex(salt)}$${bytesToHex(derived)}`;
}

export async function verifyPin(
  pin: string,
  storedHash: string,
): Promise<boolean> {
  const parts = storedHash.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2_sha256') return false;
  const iterations = Number(parts[1]);
  if (!Number.isInteger(iterations) || iterations < 10_000 || iterations > 1_000_000) {
    return false;
  }
  const salt = hexToBytes(parts[2]);
  const expected = hexToBytes(parts[3]);
  if (!salt || !expected) return false;
  const actual = await derivePbkdf2(pin, salt, iterations);
  return timingSafeEqual(actual, expected);
}

async function importSigningKey(masterSecret: string): Promise<CryptoKey> {
  const rawKey = await crypto.subtle.importKey(
    'raw',
    encoder.encode(masterSecret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const derivedBytes = await crypto.subtle.sign(
    'HMAC',
    rawKey,
    encoder.encode(TOKEN_DOMAIN_SEPARATOR),
  );
  return crypto.subtle.importKey(
    'raw',
    derivedBytes,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  );
}

export function readPinSigningSecret(serviceKey: string): string {
  const custom = Deno.env.get('FILELINK_PIN_SECRET')?.trim();
  return custom || serviceKey;
}

export async function signPinToken(
  payload: PinTokenPayload,
  masterSecret: string,
): Promise<string> {
  const payloadB64 = bytesToBase64Url(encoder.encode(JSON.stringify(payload)));
  const key = await importSigningKey(masterSecret);
  const sig = await crypto.subtle.sign(
    'HMAC',
    key,
    encoder.encode(payloadB64),
  );
  return `${payloadB64}.${bytesToBase64Url(new Uint8Array(sig))}`;
}

export async function verifyPinToken(
  token: string,
  masterSecret: string,
): Promise<PinTokenPayload | null> {
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0 || token.indexOf('.', dotIdx + 1) !== -1) return null;
  const payloadB64 = token.slice(0, dotIdx);
  const sigB64 = token.slice(dotIdx + 1);
  const providedSig = base64UrlToBytes(sigB64);
  if (!providedSig) return null;

  const key = await importSigningKey(masterSecret);
  const expectedSig = new Uint8Array(
    await crypto.subtle.sign('HMAC', key, encoder.encode(payloadB64)),
  );
  if (!timingSafeEqual(providedSig, expectedSig)) return null;

  const payloadBytes = base64UrlToBytes(payloadB64);
  if (!payloadBytes) return null;
  try {
    const parsed = JSON.parse(decoder.decode(payloadBytes)) as Partial<PinTokenPayload>;
    if (
      typeof parsed.did !== 'string' ||
      typeof parsed.uid !== 'string' ||
      typeof parsed.ver !== 'number' ||
      typeof parsed.scp !== 'string' ||
      typeof parsed.iat !== 'number' ||
      typeof parsed.exp !== 'number'
    ) {
      return null;
    }
    const nowSec = Math.floor(Date.now() / 1000);
    if (parsed.exp <= nowSec) return null;
    return parsed as PinTokenPayload;
  } catch {
    return null;
  }
}

export async function resolveActiveFilelinkAppId(
  supabase: SupabaseClient,
): Promise<string | null> {
  const { data, error } = await supabase
    .from('tyapp_app')
    .select('tb_tyapp_app_id, name, status, deleted_at')
    .is('deleted_at', null)
    .eq('status', RECORD_ACTIVE);

  if (error || !data) return null;
  const match = data.find(
    (row) => typeof row.name === 'string' && row.name.toLowerCase() === FILELINK_SCOPE,
  );
  return match ? String(match.tb_tyapp_app_id) : null;
}

export async function userHasFilelinkAccess(
  supabase: SupabaseClient,
  userId: string,
  filelinkAppId?: string | null,
): Promise<boolean> {
  const { data: user, error: userError } = await supabase
    .from('tyapp_user')
    .select('user_id, role, status, deleted_at')
    .eq('user_id', userId)
    .maybeSingle();

  if (userError || !user || user.deleted_at || user.status !== RECORD_ACTIVE) {
    return false;
  }
  if (user.role >= SUPER_ADMIN_ROLE) return true;

  const appId = filelinkAppId === undefined
    ? await resolveActiveFilelinkAppId(supabase)
    : filelinkAppId;
  if (!appId) return false;

  const { data: grant, error: grantError } = await supabase
    .from('tyapp_user_app_access')
    .select('app_id')
    .eq('user_id', userId)
    .eq('app_id', appId)
    .maybeSingle();

  return !grantError && !!grant;
}
