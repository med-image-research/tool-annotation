import 'server-only';
import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import {
  createDoctorIfAbsent,
  findDoctorById,
} from './persistence/doctors.repository';
import type { AuthUser } from '@/lib/types/auth';
import type { DoctorLoginResponse } from '@/lib/types/api';

export const SESSION_COOKIE_NAME = 'vixray_session';
export const SESSION_MAX_AGE_SEC = 60 * 60 * 24 * 14;

export async function startDoctorSession(
  displayName: string,
  resume: boolean
): Promise<DoctorLoginResponse> {
  const { doctor: user, created } = await createDoctorIfAbsent(displayName);
  // A concurrent first visit must also confirm before reusing the same identity.
  return !created && !resume
    ? { status: 'returning', displayName: user.displayName }
    : { status: 'signed_in', user };
}

function getAuthSecret(): string {
  return (
    process.env.AUTH_SECRET?.trim() ||
    process.env.SESSION_SECRET?.trim() ||
    'vixray-local-dev-session-secret-change-in-prod'
  );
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
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString(
    'base64url'
  );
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
  if (
    sigBuf.length !== expBuf.length ||
    !crypto.timingSafeEqual(sigBuf, expBuf)
  ) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as SessionTokenPayload;
    if (
      typeof parsed.uid !== 'string' ||
      !parsed.uid ||
      typeof parsed.exp !== 'number'
    )
      return null;
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed.uid;
  } catch {
    return null;
  }
}

export async function getSessionUser(): Promise<AuthUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const userId = verifySessionToken(token);
  if (!userId) return null;
  return findDoctorById(userId);
}
