export const DOCTOR_NAME_MAX_LENGTH = 80;

/** Names identify research contributions; they do not authenticate a person. */
export function normalizeDoctorName(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const name = input.normalize('NFKC').replace(/\s+/gu, ' ').trim();
  if (
    !name ||
    name.length > DOCTOR_NAME_MAX_LENGTH ||
    /[\p{Cc}\p{Cf}]/u.test(name)
  )
    return null;
  return name;
}

export function doctorIdentityKey(name: string): string {
  return name.toLocaleLowerCase('vi');
}
