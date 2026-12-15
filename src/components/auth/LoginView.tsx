'use client';

import { useRef, useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Loader2 } from 'lucide-react';
import {
  DOCTOR_NAME_MAX_LENGTH,
  normalizeDoctorName,
} from '@/domain/auth/doctor-identity';
import { loginDoctor } from '@/client/auth.api';
import { LoginCanvasBg } from '@/components/auth/LoginCanvasBg';
import { TextField } from '@/components/ui/TextField';

export function LoginView() {
  const queryClient = useQueryClient();
  const [displayName, setDisplayName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [nameInvalid, setNameInvalid] = useState(false);
  const [returningName, setReturningName] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    if (!normalizeDoctorName(displayName)) {
      setError('Vui lòng nhập tên hoặc biệt danh hợp lệ (tối đa 80 ký tự).');
      setNameInvalid(true);
      inputRef.current?.focus();
      return;
    }
    setNameInvalid(false);
    setLoading(true);
    setError('');
    try {
      const data = await loginDoctor(displayName, returningName !== null);
      if (data.status === 'returning') {
        setReturningName(data.displayName);
        setLoading(false);
        return;
      }
      // Case query keys are shared; discard the previous doctor's cached projections.
      queryClient.clear();
      window.location.replace('/');
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : 'Không thể kết nối tới máy chủ.'
      );
      setLoading(false);
    }
  }

  return (
    <main
      className="relative isolate min-h-dvh w-full overflow-hidden flex items-center justify-center px-5 py-10 bg-[#f5f8fb] text-slate-800"
      data-theme="light"
    >
      <LoginCanvasBg />
      <div className="relative z-10 w-full max-w-md rounded-2xl border border-slate-200 bg-white/95 p-8 shadow-sm">
        <p className="text-sm font-semibold tracking-wide text-sky-700">
          ViX-Ray
        </p>
        <h1 className="mt-5 text-2xl font-semibold tracking-tight">Bắt đầu</h1>
        <p className="mt-2 text-sm leading-6 text-slate-500">
          Nhập tên hoặc biệt danh để ghi nhận phần đánh giá của bác sĩ.
        </p>
        <form
          onSubmit={handleSubmit}
          className="mt-7 space-y-4"
          aria-busy={loading}
        >
          <div>
            <label htmlFor="doctor-name" className="block text-sm font-medium">
              Tên hoặc biệt danh
            </label>
            <TextField
              ref={inputRef}
              id="doctor-name"
              name="displayName"
              autoFocus
              autoComplete="nickname"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              enterKeyHint="go"
              required
              maxLength={DOCTOR_NAME_MAX_LENGTH}
              value={displayName}
              disabled={loading}
              onChange={(event) => {
                setDisplayName(event.target.value);
                setReturningName(null);
                setError('');
                setNameInvalid(false);
              }}
              placeholder="Ví dụ: BS. Nguyễn A"
              aria-describedby={
                nameInvalid
                  ? 'identity-note doctor-name-error'
                  : 'identity-note'
              }
              aria-invalid={nameInvalid}
              className="mt-2"
            />
          </div>
          {returningName && (
            <div
              role="status"
              className="rounded-lg border border-sky-200 bg-sky-50 px-4 py-3"
            >
              <p className="text-sm font-semibold text-sky-900">
                Tên này đã được sử dụng trước đây
              </p>
              <p className="mt-1 text-sm leading-6 text-slate-600">
                Tiếp tục với <strong>{returningName}</strong> nếu đây là tên bác
                sĩ đã dùng. Nếu trùng với người khác, hãy dùng tên hoặc biệt
                danh khác.
              </p>
            </div>
          )}
          {error && (
            <p
              id="doctor-name-error"
              role="alert"
              className="text-sm text-rose-700"
            >
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={loading}
            className="h-12 w-full rounded-lg bg-sky-700 text-white font-semibold flex items-center justify-center gap-2 hover:bg-sky-800 disabled:opacity-50"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ArrowRight className="h-4 w-4" />
            )}
            {loading
              ? 'Đang mở phiên…'
              : returningName
                ? 'Tiếp tục'
                : 'Bắt đầu đánh giá'}
          </button>
          {returningName && (
            <button
              type="button"
              disabled={loading}
              onClick={() => {
                setReturningName(null);
                setDisplayName('');
                setError('');
                setNameInvalid(false);
                inputRef.current?.focus();
              }}
              className="min-h-10 w-full rounded-lg text-sm font-medium text-sky-800 hover:bg-sky-50 disabled:opacity-50"
            >
              Dùng tên khác
            </button>
          )}
        </form>
        <p id="identity-note" className="mt-5 text-xs leading-5 text-slate-500">
          Không cần mật khẩu. Tên này chỉ dùng để ghi nhận đánh giá, không xác
          minh danh tính. Lần sau hãy dùng cùng tên để tiếp tục, chọn biệt danh
          riêng để tránh trùng với người khác.
        </p>
      </div>
    </main>
  );
}
