// Server-only admin passcode hashing (PBKDF2-SHA256) and HMAC-SHA256 cookie sessions.
// Load ONLY via dynamic import inside server handlers/functions so nothing ships to the client.

const DEFAULT_ADMIN_PASSCODE_HASH =
  "pbkdf2$sha256$100000$ac74e557761d133c7e4db33314233253$ed3bbc33b4216fd004f14351b4966bbd44c5b52775142a8791b85531246cd24b";

export const ADMIN_SESSION_COOKIE_NAME = "grvnth_admin_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days
const MAX_FAILED_ATTEMPTS = 10;
const RATE_LIMIT_WINDOW_MS = 5 * 60 * 1000;

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

const globalAuthState = globalThis as unknown as {
  __GRVNTH_AUTH_ATTEMPTS__?: Map<string, { count: number; resetAt: number }>;
};

function getAttemptStore(): Map<string, { count: number; resetAt: number }> {
  if (!globalAuthState.__GRVNTH_AUTH_ATTEMPTS__) {
    globalAuthState.__GRVNTH_AUTH_ATTEMPTS__ = new Map();
  }
  return globalAuthState.__GRVNTH_AUTH_ATTEMPTS__;
}

function getEnvVar(name: string): string {
  if (typeof process === "undefined" || !process.env) return "";
  return (process.env[name] ?? "").trim();
}

function bytesToHex(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i].toString(16).padStart(2, "0");
  }
  return out;
}

function hexToBytes(hex: string): Uint8Array | null {
  if (!hex || hex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(hex)) {
    return null;
  }
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(value: string): Uint8Array | null {
  if (!value || !/^[A-Za-z0-9_-]+$/.test(value)) return null;
  try {
    const pad = "===".slice((value.length + 3) % 4);
    const padded = value.replace(/-/g, "+").replace(/_/g, "/") + pad;
    const binary = atob(padded);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      out[i] = binary.charCodeAt(i);
    }
    return out;
  } catch {
    return null;
  }
}

function timingSafeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  const maxLen = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < maxLen; i += 1) {
    diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  }
  return diff === 0;
}

async function sha256Bytes(value: string): Promise<Uint8Array> {
  const digest = await globalThis.crypto.subtle.digest("SHA-256", textEncoder.encode(value));
  return new Uint8Array(digest);
}

async function derivePbkdf2Sha256(
  passcode: string,
  salt: Uint8Array,
  iterations: number,
  byteLength: number,
): Promise<Uint8Array> {
  const keyMaterial = await globalThis.crypto.subtle.importKey(
    "raw",
    textEncoder.encode(passcode),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await globalThis.crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: salt as BufferSource,
      iterations,
      hash: "SHA-256",
    },
    keyMaterial,
    byteLength * 8,
  );
  return new Uint8Array(bits);
}

export async function hashPasscodePbkdf2(passcode: string): Promise<string> {
  const salt = new Uint8Array(16);
  globalThis.crypto.getRandomValues(salt);
  const iterations = 100000;
  const derived = await derivePbkdf2Sha256(passcode.trim(), salt, iterations, 32);
  return `pbkdf2$sha256$${iterations}$${bytesToHex(salt)}$${bytesToHex(derived)}`;
}

async function verifyPbkdf2Hash(passcode: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split("$");
  if (parts.length !== 5 || parts[0] !== "pbkdf2" || parts[1] !== "sha256") {
    return false;
  }
  const iterations = Number.parseInt(parts[2], 10);
  if (!Number.isFinite(iterations) || iterations < 1000 || iterations > 1000000) {
    return false;
  }
  const salt = hexToBytes(parts[3]);
  const expected = hexToBytes(parts[4]);
  if (!salt || !expected || salt.length < 8 || expected.length < 16) {
    return false;
  }
  const actual = await derivePbkdf2Sha256(passcode, salt, iterations, expected.length);
  return timingSafeEqualBytes(actual, expected);
}

export async function verifyAdminPasscode(passcode: string): Promise<boolean> {
  const candidate = passcode.trim();
  if (!candidate) return false;

  const envPasscode = getEnvVar("ADMIN_PASSCODE");
  if (envPasscode) {
    const [candidateDigest, expectedDigest] = await Promise.all([
      sha256Bytes(candidate),
      sha256Bytes(envPasscode),
    ]);
    return timingSafeEqualBytes(candidateDigest, expectedDigest);
  }

  const storedHash = getEnvVar("ADMIN_PASSCODE_HASH") || DEFAULT_ADMIN_PASSCODE_HASH;
  return verifyPbkdf2Hash(candidate, storedHash);
}

async function getSessionHmacKey(): Promise<CryptoKey> {
  const secretSeed =
    getEnvVar("ADMIN_SESSION_SECRET") ||
    getEnvVar("ADMIN_PASSCODE") ||
    getEnvVar("SUPABASE_SERVICE_ROLE_KEY") ||
    getEnvVar("ADMIN_PASSCODE_HASH") ||
    DEFAULT_ADMIN_PASSCODE_HASH;

  const keyMaterial = await sha256Bytes(`grvnth-admin-session-v1:${secretSeed}`);
  return globalThis.crypto.subtle.importKey(
    "raw",
    keyMaterial as BufferSource,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

export async function createAdminSessionToken(): Promise<string> {
  const payload = {
    role: "admin",
    exp: Date.now() + SESSION_TTL_SECONDS * 1000,
  };
  const payloadB64 = toBase64Url(textEncoder.encode(JSON.stringify(payload)));
  const key = await getSessionHmacKey();
  const sig = await globalThis.crypto.subtle.sign("HMAC", key, textEncoder.encode(payloadB64));
  return `${payloadB64}.${toBase64Url(new Uint8Array(sig))}`;
}

export async function verifyAdminSessionToken(token: string | undefined | null): Promise<boolean> {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;

  const [payloadB64, sigB64] = parts;
  const sigBytes = fromBase64Url(sigB64);
  const payloadBytes = fromBase64Url(payloadB64);
  if (!sigBytes || !payloadBytes) return false;

  try {
    const key = await getSessionHmacKey();
    const expectedSig = new Uint8Array(
      await globalThis.crypto.subtle.sign("HMAC", key, textEncoder.encode(payloadB64)),
    );
    if (!timingSafeEqualBytes(sigBytes, expectedSig)) {
      return false;
    }

    const parsed = JSON.parse(textDecoder.decode(payloadBytes)) as {
      role?: unknown;
      exp?: unknown;
    };
    return (
      parsed?.role === "admin" && typeof parsed.exp === "number" && parsed.exp > Date.now()
    );
  } catch {
    return false;
  }
}

function parseCookieValue(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  const cookies = cookieHeader.split(";");
  for (const part of cookies) {
    const eqIndex = part.indexOf("=");
    if (eqIndex === -1) continue;
    const key = part.slice(0, eqIndex).trim();
    if (key === name) {
      return decodeURIComponent(part.slice(eqIndex + 1).trim());
    }
  }
  return null;
}

export async function isAdminRequestAuthenticated(request: Request): Promise<boolean> {
  const token = parseCookieValue(request.headers.get("cookie"), ADMIN_SESSION_COOKIE_NAME);
  return verifyAdminSessionToken(token);
}

function isHttpsRequest(request: Request): boolean {
  try {
    if (new URL(request.url).protocol === "https:") return true;
  } catch {
    // Ignore malformed URL
  }
  const forwardedProto = request.headers.get("x-forwarded-proto");
  return forwardedProto?.split(",")[0]?.trim().toLowerCase() === "https";
}

function formatAdminSessionCookie(value: string, maxAge: number, request: Request): string {
  const secureAttr = isHttpsRequest(request) ? "; Secure" : "";
  return [
    `${ADMIN_SESSION_COOKIE_NAME}=${value}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAge}${secureAttr}`,
  ].join("; ");
}

export function buildAdminSessionCookieHeader(token: string, request: Request): string {
  return formatAdminSessionCookie(encodeURIComponent(token), SESSION_TTL_SECONDS, request);
}

export function buildAdminLogoutCookieHeader(request: Request): string {
  return formatAdminSessionCookie("", 0, request);
}

function getClientIpKey(request: Request): string {
  return (
    request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "global"
  );
}

export function checkLoginRateLimit(
  request: Request,
): { allowed: boolean; retryAfterSeconds: number } {
  const store = getAttemptStore();
  const key = getClientIpKey(request);
  const now = Date.now();
  const entry = store.get(key);
  if (!entry || entry.resetAt <= now) {
    return { allowed: true, retryAfterSeconds: 0 };
  }
  if (entry.count >= MAX_FAILED_ATTEMPTS) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
    };
  }
  return { allowed: true, retryAfterSeconds: 0 };
}

export function recordFailedLoginAttempt(request: Request): void {
  const store = getAttemptStore();
  const key = getClientIpKey(request);
  const now = Date.now();
  const existing = store.get(key);
  if (!existing || existing.resetAt <= now) {
    store.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
  } else {
    existing.count += 1;
  }
}

export function clearFailedLoginAttempts(request: Request): void {
  getAttemptStore().delete(getClientIpKey(request));
}
