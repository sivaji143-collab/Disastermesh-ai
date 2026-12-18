import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { db } from './db.ts';

export type UserRole = 'CITIZEN' | 'VOLUNTEER' | 'RESCUE_COORDINATOR' | 'ADMIN';

const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

export interface AuthenticatedUser {
  id: string;
  full_name: string;
  email: string;
  role: UserRole;
  preferred_language: string;
  location_consent: boolean;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthenticatedUser;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

export function signSessionToken(user: { id: string; role: UserRole; email: string }): string {
  const payload = {
    sub: user.id,
    role: user.role,
    email: user.email,
    exp: Date.now() + 1000 * 60 * 60 * 12,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): { sub: string; role: UserRole; email: string } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
      sub: string;
      role: UserRole;
      email: string;
      exp: number;
    };
    if (!payload.sub || !payload.exp || Date.now() > payload.exp) {
      return null;
    }
    return { sub: payload.sub, role: payload.role, email: payload.email };
  } catch {
    return null;
  }
}

export function attachOptionalUser(req: AuthenticatedRequest, _res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    const claims = verifySessionToken(token);
    if (claims) {
      const row = db
        .prepare('SELECT id, full_name, email, role, preferred_language, location_consent FROM users WHERE id = ? AND is_active = 1')
        .get(claims.sub) as
        | {
            id: string;
            full_name: string;
            email: string;
            role: UserRole;
            preferred_language: string;
            location_consent: number;
          }
        | undefined;
      if (row) {
        req.user = {
          id: row.id,
          full_name: row.full_name,
          email: row.email,
          role: row.role,
          preferred_language: row.preferred_language,
          location_consent: Boolean(row.location_consent),
        };
      }
    }
  }
  next();
}

export function requireAuth(roles?: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (roles && !roles.includes(req.user.role)) {
      res.status(403).json({ error: `Role ${req.user.role} is not authorized for this action` });
      return;
    }
    next();
  };
}

export function hasClaimedAdmin(): boolean {
  const row = db
    .prepare("SELECT COUNT(*) as cnt FROM users WHERE role IN ('ADMIN', 'RESCUE_COORDINATOR') AND is_active = 1")
    .get() as { cnt: number };
  return row.cnt > 0;
}
