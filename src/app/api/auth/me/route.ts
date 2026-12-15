import { connection } from 'next/server';
import { getSessionUser } from '@/server/auth/auth.service';

export async function GET() {
  await connection();
  return Response.json(
    { user: await getSessionUser() },
    {
      headers: { 'Cache-Control': 'no-store' },
    }
  );
}
