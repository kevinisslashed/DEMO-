import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { getDb } from './db';

const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours
const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');

function getSigningSecret(): string {
  const envSecret = process.env.SESSION_SECRET?.trim();
  return envSecret && envSecret.length >= 16 ? envSecret : EPHEMERAL_SECRET;
}

function getEnvPasscode(): string | null {
  const passcode = process.env.ADMIN_PASSCODE?.trim();
  return passcode && passcode.length > 0 ? passcode : null;
}

function getStoredPasswordHash(): string | null {
  const db = getDb();
  const row = db
    .prepare('SELECT value FROM admin_config WHERE key = ?')
    .get('admin_password_hash') as { value: string } | undefined;
  return row?.value || null;
}

export function getAdminAuthMode(): {
  configured: boolean;
  source: 'env' | 'database' | 'unclaimed';
} {
  if (getEnvPasscode()) {
    return { configured: true, source: 'env' };
  }
  if (getStoredPasswordHash()) {
    return { configured: true, source: 'database' };
  }
  return { configured: false, source: 'unclaimed' };
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyScryptHash(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function verifyAdminPasscode(input: string): boolean {
  const envPasscode = getEnvPasscode();
  if (envPasscode) {
    const a = crypto.createHash('sha256').update(input).digest();
    const b = crypto.createHash('sha256').update(envPasscode).digest();
    return crypto.timingSafeEqual(a, b);
  }
  const storedHash = getStoredPasswordHash();
  if (!storedHash) return false;
  return verifyScryptHash(input, storedHash);
}

export function claimInitialAdminPassword(password: string): { ok: boolean; error?: string } {
  const mode = getAdminAuthMode();
  if (mode.configured) {
    return { ok: false, error: 'Admin password is already configured.' };
  }
  if (password.length < 8) {
    return { ok: false, error: 'Password must be at least 8 characters.' };
  }
  const db = getDb();
  const hash = hashPassword(password);
  const result = db
    .prepare('INSERT OR IGNORE INTO admin_config (key, value) VALUES (?, ?)')
    .run('admin_password_hash', hash);
  if (result.changes === 0) {
    return { ok: false, error: 'Admin password was already claimed.' };
  }
  return { ok: true };
}

export function issueSessionToken(): string {
  const payload = Buffer.from(
    JSON.stringify({
      role: 'admin',
      exp: Date.now() + SESSION_TTL_MS,
      nonce: crypto.randomBytes(8).toString('hex'),
    }),
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySessionToken(token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  if (!payload || !sig) return false;

  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payload)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return false;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return false;

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      role?: string;
      exp?: number;
    };
    if (parsed.role !== 'admin') return false;
    if (typeof parsed.exp !== 'number' || parsed.exp < Date.now()) return false;
    return true;
  } catch {
    return false;
  }
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!verifySessionToken(token)) {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    return;
  }
  next();
}
