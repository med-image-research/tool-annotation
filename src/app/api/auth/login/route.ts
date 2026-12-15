import { NextResponse } from 'next/server';
import { normalizeDoctorName } from '@/domain/auth/doctor-identity';
import type { DoctorLoginResponse } from '@/lib/types/api';
import {
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE_SEC,
  signSessionToken,
  startDoctorSession,
} from '@/server/auth/auth.service';

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }
  const displayName = normalizeDoctorName(
    body && typeof body === 'object' && 'displayName' in body
      ? body.displayName
      : undefined
  );
  if (!displayName)
    return NextResponse.json(
      { error: 'Vui lòng nhập tên hoặc biệt danh (tối đa 80 ký tự).' },
      { status: 400 }
    );
  const resume =
    body && typeof body === 'object' && 'resume' in body ? body.resume : false;
  if (typeof resume !== 'boolean') {
    return NextResponse.json(
      { error: 'Invalid resume value' },
      { status: 400 }
    );
  }
  try {
    const result = await startDoctorSession(displayName, resume);
    const response = NextResponse.json<DoctorLoginResponse>(result);
    if (result.status === 'returning') return response;
    response.cookies.set(
      SESSION_COOKIE_NAME,
      signSessionToken(result.user.id),
      {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        path: '/',
        maxAge: SESSION_MAX_AGE_SEC,
      }
    );
    return response;
  } catch (error) {
    console.error('Failed to start doctor session:', error);
    return NextResponse.json(
      { error: 'Không thể mở phiên. Vui lòng thử lại.' },
      { status: 500 }
    );
  }
}
