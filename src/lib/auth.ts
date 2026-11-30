import crypto from 'node:crypto';
import { and, asc, eq, sql } from 'drizzle-orm';
import { cookies } from 'next/headers';
import { getDb, hasDatabase } from '@/db';
import { users } from '@/db/schema';
import type { AuthUser, UserRole } from './types';

export const SESSION_COOKIE_NAME = 'vixray_session';
const SESSION_MAX_AGE_SEC = 60 * 60 * 24 * 14;

export const DEFAULT_SEED_USERS: Array<{
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
  reviewerSlot: number;
  seedPassword: string;
}> = [
  {
    id: 'user1',
    username: 'user1',
    displayName: 'Bác sĩ 1',
    role: 'reviewer',
    reviewerSlot: 1,
    seedPassword: 'bs1@vixray',
  },
  {
    id: 'user2',
    username: 'user2',
    displayName: 'Bác sĩ 2',
    role: 'reviewer',
    reviewerSlot: 2,
    seedPassword: 'bs2@vixray',
  },
  {
    id: 'user3',
    username: 'user3',
    displayName: 'Bác sĩ 3',
    role: 'adjudicator',
    reviewerSlot: 3,
    seedPassword: 'bs3@vixray',
  },
];

function getAuthSecret(): string {
  return (
    process.env.AUTH_SECRET?.trim() ||
    process.env.SESSION_SECRET?.trim() ||
    'vixray-local-dev-session-secret-change-in-prod'
  );
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

interface SessionTokenPayload {
  uid: string;
  exp: number;
}

export function signSessionToken(userId: string): string {
  const payload: SessionTokenPayload = {
    uid: userId,
    exp: Math.floor(Date.now() / 1000) + SESSION_MAX_AGE_SEC,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getAuthSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string | undefined): string | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getAuthSecret())
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as SessionTokenPayload;
    if (!parsed.uid || typeof parsed.exp !== 'number') return null;
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed.uid;
  } catch {
    return null;
  }
}

export async function findUserById(userId: string): Promise<AuthUser | null> {
  if (!hasDatabase()) {
    const seed = DEFAULT_SEED_USERS.find((u) => u.id === userId);
    if (!seed) return null;
    return {
      id: seed.id,
      username: seed.username,
      displayName: seed.displayName,
      role: seed.role,
      reviewerSlot: seed.reviewerSlot,
    };
  }

  try {
    const db = getDb();
    const rows = await db
      .select({
        id: users.id,
        username: users.username,
        displayName: users.displayName,
        role: users.role,
        reviewerSlot: users.reviewerSlot,
      })
      .from(users)
      .where(and(eq(users.id, userId), eq(users.isActive, true)))
      .limit(1);

    if (rows.length === 0) return null;
    const r = rows[0];
    return {
      id: r.id,
      username: r.username,
      displayName: r.displayName,
      role: (r.role as UserRole) || 'reviewer',
      reviewerSlot: r.reviewerSlot,
    };
  } catch {
    return null;
  }
}

export async function authenticateUser(
  username: string,
  password: string
): Promise<AuthUser | null> {
  const cleanUser = username.trim().toLowerCase();
  if (!cleanUser || !password) return null;

  if (!hasDatabase()) {
    const seed = DEFAULT_SEED_USERS.find((u) => u.username.toLowerCase() === cleanUser);
    if (!seed || password !== seed.seedPassword) return null;
    return {
      id: seed.id,
      username: seed.username,
      displayName: seed.displayName,
      role: seed.role,
      reviewerSlot: seed.reviewerSlot,
    };
  }

  const db = getDb();
  const rows = await db
    .select({
      id: users.id,
      username: users.username,
      displayName: users.displayName,
      passwordHash: users.passwordHash,
      role: users.role,
      reviewerSlot: users.reviewerSlot,
    })
    .from(users)
    .where(and(sql`LOWER(${users.username}) = ${cleanUser}`, eq(users.isActive, true)))
    .limit(1);

  if (rows.length === 0) return null;
  const r = rows[0];
  if (!verifyPassword(password, r.passwordHash)) return null;

  return {
    id: r.id,
    username: r.username,
    displayName: r.displayName,
    role: (r.role as UserRole) || 'reviewer',
    reviewerSlot: r.reviewerSlot,
  };
}

export async function getSessionUser(): Promise<AuthUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const userId = verifySessionToken(token);
  if (!userId) return null;
  return findUserById(userId);
}

export async function listPublicUsers(): Promise<AuthUser[]> {
  if (!hasDatabase()) {
    return DEFAULT_SEED_USERS.map((u) => ({
      id: u.id,
      username: u.username,
      displayName: u.displayName,
      role: u.role,
      reviewerSlot: u.reviewerSlot,
    }));
  }

  try {
    const db = getDb();
    const rows = await db
      .select({
        id: users.id,
        username: users.username,
        displayName: users.displayName,
        role: users.role,
        reviewerSlot: users.reviewerSlot,
      })
      .from(users)
      .where(eq(users.isActive, true))
      .orderBy(sql`COALESCE(${users.reviewerSlot}, 99) ASC`, asc(users.username));

    return rows.map((r) => ({
      id: r.id,
      username: r.username,
      displayName: r.displayName,
      role: (r.role as UserRole) || 'reviewer',
      reviewerSlot: r.reviewerSlot,
    }));
  } catch {
    return DEFAULT_SEED_USERS.map((u) => ({
      id: u.id,
      username: u.username,
      displayName: u.displayName,
      role: u.role,
      reviewerSlot: u.reviewerSlot,
    }));
  }
}
