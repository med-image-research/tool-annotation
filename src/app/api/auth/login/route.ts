import { NextResponse } from 'next/server';
import {
  SESSION_COOKIE_NAME,
  authenticateUser,
  findUserById,
  signSessionToken,
} from '@/server/auth.service';

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      userId?: string;
      username?: string;
      password?: string;
    };

    let user = null;

    if (body.userId?.trim()) {
      user = await findUserById(body.userId.trim());
    } else {
      const username = (body.username ?? '').trim();
      const password = body.password ?? '';
      if (!username || !password) {
        return NextResponse.json(
          { error: 'Vui lòng chọn bác sĩ để đăng nhập' },
          { status: 400 }
        );
      }
      user = await authenticateUser(username, password);
    }

    if (!user) {
      return NextResponse.json(
        { error: 'Không tìm thấy tài khoản bác sĩ' },
        { status: 401 }
      );
    }

    const token = signSessionToken(user.id);
    const res = NextResponse.json({ user });
    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 24 * 14,
    });
    return res;
  } catch (err) {
    console.error('Login error:', err);
    return NextResponse.json({ error: 'Đăng nhập thất bại' }, { status: 500 });
  }
}
