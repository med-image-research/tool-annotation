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
    accent:
      'hover:border-cyan-400/60 hover:bg-cyan-500/15 focus-visible:ring-cyan-400/40',
    dotColor: 'bg-cyan-400',
  },
  {
    id: 'user2',
    label: 'Bác sĩ 2',
    desc: 'Kiểm duyệt độc lập',
    accent:
      'hover:border-violet-400/60 hover:bg-violet-500/15 focus-visible:ring-violet-400/40',
    dotColor: 'bg-violet-400',
  },
  {
    id: 'user3',
    label: 'Bác sĩ 3',
    desc: 'Chốt kết quả khi BS 1 & 2 trái ý kiến',
    accent:
      'hover:border-amber-400/60 hover:bg-amber-500/15 focus-visible:ring-amber-400/40',
    dotColor: 'bg-amber-400',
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
    <div className="relative min-h-dvh h-dvh w-full overflow-y-auto flex items-center justify-center p-4 bg-[#040814] text-slate-100">
      <LoginCanvasBg />

      <div className="relative z-10 w-full max-w-sm rounded-3xl border border-white/15 bg-slate-950/65 backdrop-blur-2xl shadow-[0_24px_80px_rgba(6,182,212,0.22)] p-7 sm:p-8">
        <h1 className="text-2xl font-bold tracking-tight text-center mb-6 bg-gradient-to-r from-white via-cyan-200 to-violet-200 bg-clip-text text-transparent">
          ViX-Ray
        </h1>

        <div className="space-y-3">
          {DOCTOR_ACCOUNTS.map((doc) => {
            const isLoading = loadingId === doc.id;
            return (
              <button
                key={doc.id}
                type="button"
                disabled={loadingId !== null}
                onClick={() => void handleSelectDoctor(doc.id)}
                className={`w-full group flex items-center justify-between gap-3 px-4 py-3.5 rounded-2xl border border-white/15 bg-white/6 text-left transition-all cursor-pointer disabled:opacity-60 focus:outline-none focus-visible:ring-2 ${doc.accent}`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className={`w-2 h-2 rounded-full ${doc.dotColor}`} />
                    <span className="text-sm font-semibold text-white">
                      {doc.label}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5 truncate">
                    {doc.desc}
                  </p>
                </div>

                {isLoading ? (
                  <Loader2 className="w-4 h-4 text-cyan-300 animate-spin shrink-0" />
                ) : (
                  <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-white group-hover:translate-x-0.5 transition-all shrink-0" />
                )}
              </button>
            );
          })}
        </div>

        {error && (
          <div className="mt-4 rounded-xl bg-rose-500/15 border border-rose-500/40 px-3.5 py-2.5 text-xs text-rose-200">
            {error}
          </div>
        )}
      </div>
    </div>
  );
}
