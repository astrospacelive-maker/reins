import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { existsSync, readFileSync, writeFileSync, chmodSync } from "node:fs";
import { join } from "node:path";
import type { IncomingMessage, ServerResponse } from "node:http";
import { HOME } from "./db.js";

/**
 * Security model
 *  - The server listens on 127.0.0.1 only.
 *  - Host and Origin headers must be local (blocks DNS rebinding and cross-site requests).
 *  - People sign in to Studio with a TOTP code from an authenticator app (2FA).
 *    The TOTP secret is created from a local terminal, so the first factor is
 *    access to this machine.
 *  - AI clients use the MCP endpoint with a random API token (Bearer).
 *  - All secrets live in ~/.reins/secrets.json with owner-only permissions.
 */

const SECRETS_FILE = join(HOME, "secrets.json");

interface Secrets {
  apiToken: string;
  totpSecret: string | null;
  totpEnabled: boolean;
  lastTotpStep: number;
}

function load(): Secrets {
  if (existsSync(SECRETS_FILE)) return JSON.parse(readFileSync(SECRETS_FILE, "utf8")) as Secrets;
  const s: Secrets = { apiToken: randomBytes(32).toString("hex"), totpSecret: null, totpEnabled: false, lastTotpStep: 0 };
  persist(s);
  return s;
}

function persist(s: Secrets): void {
  writeFileSync(SECRETS_FILE, JSON.stringify(s, null, 2), { mode: 0o600 });
  try {
    chmodSync(SECRETS_FILE, 0o600);
  } catch {
    /* Windows: ACLs of the user profile already restrict access */
  }
}

export function apiToken(): string {
  return load().apiToken;
}

export function rotateApiToken(): string {
  const s = load();
  s.apiToken = randomBytes(32).toString("hex");
  persist(s);
  return s.apiToken;
}

export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

// ---------- TOTP (RFC 6238) ----------

const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function base32Encode(buf: Buffer): string {
  let bits = 0, value = 0, out = "";
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

function base32Decode(s: string): Buffer {
  let bits = 0, value = 0;
  const out: number[] = [];
  for (const c of s.replace(/=+$/, "").toUpperCase()) {
    const i = B32.indexOf(c);
    if (i < 0) continue;
    value = (value << 5) | i;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

function hotp(secret: Buffer, counter: number): string {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const h = createHmac("sha1", secret).update(msg).digest();
  const o = h[h.length - 1] & 15;
  const code = ((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(code % 1_000_000).padStart(6, "0");
}

export function totpAt(secretB32: string, timeMs: number): string {
  return hotp(base32Decode(secretB32), Math.floor(timeMs / 30_000));
}

/** Starts 2FA enrollment: a new secret that becomes active after confirmEnrollment. */
export function beginEnrollment(label = "Reins"): { secret: string; uri: string } {
  const s = load();
  s.totpSecret = base32Encode(randomBytes(20));
  s.totpEnabled = false;
  persist(s);
  const uri = `otpauth://totp/${encodeURIComponent(label)}:local?secret=${s.totpSecret}&issuer=${encodeURIComponent(label)}&algorithm=SHA1&digits=6&period=30`;
  return { secret: s.totpSecret, uri };
}

export function confirmEnrollment(code: string): boolean {
  const s = load();
  if (!s.totpSecret) return false;
  if (!checkCode(s, code)) return false;
  s.totpEnabled = true;
  persist(s);
  return true;
}

export function twoFactorEnabled(): boolean {
  const s = load();
  return s.totpEnabled && !!s.totpSecret;
}

/** Accepts the current code and one step either side; never the same step twice. */
function checkCode(s: Secrets, code: string): boolean {
  if (!/^\d{6}$/.test(code) || !s.totpSecret) return false;
  const now = Math.floor(Date.now() / 30_000);
  for (const step of [now - 1, now, now + 1]) {
    if (step <= s.lastTotpStep) continue; // replay protection
    if (safeEqual(hotp(base32Decode(s.totpSecret), step), code)) {
      s.lastTotpStep = step;
      persist(s);
      return true;
    }
  }
  return false;
}

// ---------- sign-in attempts and sessions ----------

const MAX_FAILS = 5;
const LOCKOUT_MS = 5 * 60_000;
let fails = 0;
let lockedUntil = 0;

export function verifyLogin(code: string): { ok: boolean; reason?: string } {
  if (Date.now() < lockedUntil) {
    return { ok: false, reason: `Too many attempts. Try again in ${Math.ceil((lockedUntil - Date.now()) / 1000)}s.` };
  }
  const s = load();
  if (!s.totpEnabled) return { ok: false, reason: "2FA is not set up. Run: reins 2fa" };
  if (checkCode(s, code)) {
    fails = 0;
    return { ok: true };
  }
  fails++;
  if (fails >= MAX_FAILS) {
    lockedUntil = Date.now() + LOCKOUT_MS;
    fails = 0;
  }
  return { ok: false, reason: "Wrong or reused code." };
}

const SESSION_MS = 12 * 60 * 60_000;
const sessions = new Map<string, number>();

export function createSession(): string {
  const id = randomBytes(32).toString("hex");
  sessions.set(id, Date.now() + SESSION_MS);
  return id;
}

export function endSession(id: string): void {
  sessions.delete(id);
}

export function sessionCookie(id: string, clear = false): string {
  return `reins_session=${clear ? "" : id}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${clear ? 0 : SESSION_MS / 1000}`;
}

function cookieValue(req: IncomingMessage, name: string): string | undefined {
  for (const part of (req.headers.cookie ?? "").split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return v.join("=");
  }
  return undefined;
}

export function sessionOf(req: IncomingMessage): string | undefined {
  const id = cookieValue(req, "reins_session");
  if (!id) return undefined;
  const exp = sessions.get(id);
  if (!exp || exp < Date.now()) {
    sessions.delete(id);
    return undefined;
  }
  return id;
}

export function hasBearer(req: IncomingMessage): boolean {
  const h = req.headers.authorization ?? "";
  const m = h.match(/^Bearer\s+(.+)$/i);
  return !!m && safeEqual(m[1].trim(), apiToken());
}

// ---------- request hygiene ----------

const LOCAL_HOSTS = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;

/** Rejects requests whose Host or Origin is not this machine. */
export function isLocalRequest(req: IncomingMessage): boolean {
  if (!LOCAL_HOSTS.test(req.headers.host ?? "")) return false;
  const origin = req.headers.origin;
  if (origin && origin !== "null") {
    try {
      if (!LOCAL_HOSTS.test(new URL(origin).host)) return false;
    } catch {
      return false;
    }
  }
  return true;
}

export function securityHeaders(res: ServerResponse): void {
  res.setHeader(
    "Content-Security-Policy",
    [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline'", // Monaco injects inline styles
      "img-src 'self' data: blob:",
      "font-src 'self' data:",
      "worker-src 'self' blob:",
      "connect-src 'self' ws://127.0.0.1:* ws://localhost:*",
      // Extensions (sandboxed, same server) and the Preview tab (local dev servers and https sites).
      "frame-src 'self' http://localhost:* http://127.0.0.1:* https:",
      "frame-ancestors 'none'",
      "base-uri 'none'",
      "form-action 'self'",
      "object-src 'none'",
    ].join("; "),
  );
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
  res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  res.setHeader("Cache-Control", "no-store");
}

/** Reads a JSON body with a hard size cap. */
export async function readJson(req: IncomingMessage, limit = 2_000_000): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of req) {
    size += (c as Buffer).length;
    if (size > limit) throw new Error("Body too large");
    chunks.push(c as Buffer);
  }
  const text = Buffer.concat(chunks).toString("utf8");
  return text ? JSON.parse(text) : {};
}
