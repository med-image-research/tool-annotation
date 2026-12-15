import type { DoctorLoginResponse } from '@/lib/types/api';
import { requestJson } from './http';

export function loginDoctor(
  displayName: string,
  resume: boolean
): Promise<DoctorLoginResponse> {
  return requestJson('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ displayName, resume }),
  });
}

export function logoutDoctor(): Promise<{ ok: boolean }> {
  return requestJson('/api/auth/logout', { method: 'POST' });
}
