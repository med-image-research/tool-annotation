'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, Loader2 } from 'lucide-react';
import { LoginCanvasBg } from './LoginCanvasBg';

const DOCTOR_ACCOUNTS = [
  {
    id: 'user1',
    label: 'Bác sĩ 1',
    desc: 'Kiểm duyệt độc lập',
  },
  {
    id: 'user2',
    label: 'Bác sĩ 2',
    desc: 'Kiểm duyệt độc lập',
  },
  {
    id: 'user3',
    label: 'Bác sĩ 3',
    desc: 'Chốt kết quả khi BS 1 & 2 trái ý kiến',
  },
] as const;

export function LoginView() {
  const router = useRouter();
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const handleSelectDoctor = async (userId: string) => {
    if (loadingId) return;
    setLoadingId(userId);
    setError('');

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId }),
      });
      const data = (await res.json()) as { user?: unknown; error?: string };
      if (!res.ok || !data.user) {
        setError(data.error || 'Đăng nhập thất bại');
        setLoadingId(null);
        return;
      }
      router.replace('/');
      router.refresh();
    } catch {
      setError('Không thể kết nối tới máy chủ');
      setLoadingId(null);
    }
  };

  return (
    <div
      className="relative isolate min-h-dvh w-full overflow-hidden flex items-center justify-center px-5 py-10 bg-[#f5f8fb] text-slate-800"
      style={{ colorScheme: 'light' }}
    >
      <LoginCanvasBg />

      <div className="relative z-10 w-full max-w-100 rounded-lg border border-sky-100 bg-white/95 shadow-[0_12px_48px_rgba(3,105,161,0.06)] p-7 sm:p-9">
        <div className="mb-8 text-center">
          <h1 className="text-[30px] font-semibold tracking-tight text-sky-800">
            ViX-Ray
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-slate-500">
            Chọn tài khoản để tiếp tục.
          </p>
        </div>

        <div className="space-y-2.5" aria-busy={loadingId !== null}>
          {DOCTOR_ACCOUNTS.map((doc) => {
            const isLoading = loadingId === doc.id;
            return (
              <button
                key={doc.id}
                type="button"
                disabled={loadingId !== null}
                onClick={() => void handleSelectDoctor(doc.id)}
                className="w-full group flex items-center justify-between gap-4 px-4 py-4 rounded-md border border-slate-200 bg-white text-left transition-colors duration-200 hover:border-sky-300 hover:bg-sky-50/60 cursor-pointer disabled:cursor-wait disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/30 focus-visible:ring-offset-2"
              >
                <div className="min-w-0">
                  <span className="text-sm font-medium text-slate-800">
                    {doc.label}
                  </span>
                  <p className="text-xs leading-relaxed text-slate-500 mt-1">
                    {doc.desc}
                  </p>
                </div>

                {isLoading ? (
                  <Loader2 className="w-4 h-4 text-sky-600 animate-spin motion-reduce:animate-none shrink-0" aria-label="Đang đăng nhập" />
                ) : (
                  <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-sky-600 transition-colors shrink-0" />
                )}
              </button>
            );
          })}
        </div>

        {error && (
          <div role="alert" className="mt-4 rounded-md bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs text-rose-700">
            {error}
          </div>
        )}
      </div>
    </div>
  );
}
