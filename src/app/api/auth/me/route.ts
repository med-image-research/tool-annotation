import { connection } from 'next/server';
import { getSessionUser, listPublicUsers } from '@/server/auth.service';

export async function GET() {
  await connection();
  try {
    const [user, users] = await Promise.all([getSessionUser(), listPublicUsers()]);
    return Response.json(
      { user, users },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('Failed to fetch session user:', err);
    return Response.json({ user: null, users: [] }, { status: 500 });
  }
}
