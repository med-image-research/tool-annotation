import 'server-only';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { and, eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { hasDatabase } from '@/server/persistence/storage';
import { users } from '@/db/schema';
import { doctorIdentityKey } from '@/domain/auth/doctor-identity';
import type { AuthUser } from '@/lib/types/auth';

const LOCAL_DOCTORS_PATH = path.join(
  process.cwd(),
  'data',
  'doctors-store.json'
);
let writeChain: Promise<unknown> = Promise.resolve();

async function readLocalDoctors(): Promise<AuthUser[]> {
  try {
    return JSON.parse(
      await fs.readFile(LOCAL_DOCTORS_PATH, 'utf8')
    ) as AuthUser[];
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw error;
  }
}

export async function findDoctorById(id: string): Promise<AuthUser | null> {
  if (!id.startsWith('doctor_')) return null;
  if (!hasDatabase())
    return (await readLocalDoctors()).find((u) => u.id === id) ?? null;
  const [row] = await getDb()
    .select()
    .from(users)
    .where(and(eq(users.id, id), eq(users.isActive, true)))
    .limit(1);
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    displayName: row.displayName,
    role:
      row.role === 'adjudicator' || row.role === 'admin'
        ? row.role
        : 'reviewer',
    reviewerSlot: row.reviewerSlot,
  };
}

export async function createDoctorIfAbsent(
  displayName: string
): Promise<{ doctor: AuthUser; created: boolean }> {
  const key = doctorIdentityKey(displayName);
  const id = `doctor_${crypto.createHash('sha256').update(key).digest('hex')}`;
  const doctor: AuthUser = {
    id,
    username: `doctor:${key}`,
    displayName,
    role: 'reviewer',
    reviewerSlot: null,
  };
  if (hasDatabase()) {
    // Deterministic IDs and ON CONFLICT make concurrent first visits safe.
    const inserted = await getDb()
      .insert(users)
      .values(doctor)
      .onConflictDoNothing({ target: users.id })
      .returning({ id: users.id });
    const existing = await findDoctorById(id);
    if (!existing) throw new Error('Doctor identity is unavailable');
    return { doctor: existing, created: inserted.length > 0 };
  }
  const operation = writeChain.then(async () => {
    const doctors = await readLocalDoctors();
    const existing = doctors.find((u) => u.id === id);
    if (existing) return { doctor: existing, created: false };
    doctors.push(doctor);
    await fs.mkdir(path.dirname(LOCAL_DOCTORS_PATH), { recursive: true });
    const tmpPath = `${LOCAL_DOCTORS_PATH}.tmp`;
    await fs.writeFile(tmpPath, JSON.stringify(doctors), 'utf8');
    await fs.rename(tmpPath, LOCAL_DOCTORS_PATH);
    return { doctor, created: true };
  });
  writeChain = operation.catch(() => undefined);
  return operation;
}
