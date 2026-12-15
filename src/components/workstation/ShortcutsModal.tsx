'use client';

import { useEffect, useId, useRef } from 'react';
import { Keyboard, X } from 'lucide-react';

interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUTS = [
  { keys: 'Cuộn chuột', desc: 'Phóng to / Thu nhỏ tại đúng vị trí con trỏ' },
  { keys: 'Giữ Space + Kéo', desc: 'Kéo di chuyển ảnh khi đang zoom lớn' },
  { keys: 'Esc', desc: 'Dừng vẽ hoặc bỏ chọn khung' },
  { keys: 'V', desc: 'Chế độ Chọn / Di chuyển / Kéo giãn BBox' },
  { keys: 'B', desc: 'Vẽ BBox mới cho Reference Finding đang chọn' },
  { keys: 'H', desc: 'Chuyển sang công cụ Kéo ảnh (Pan)' },
  { keys: '0 hoặc R', desc: 'Đưa ảnh vừa khít khung nhìn (Fit)' },
  { keys: 'I', desc: 'Đảo ngược âm bản / dương bản phim X-quang' },
  { keys: 'L', desc: 'Hiện/Ẩn nhãn RF trên ảnh' },
  { keys: '1', desc: 'Xác nhận cho Finding đang chọn' },
  { keys: '↑ / ↓', desc: 'Chuyển nhanh giữa các Finding trên cùng ảnh' },
  { keys: '[ / ]', desc: 'Chuyển sang ca trước / ca tiếp theo' },
  {
    keys: 'Ctrl + Enter',
    desc: 'Xác nhận toàn bộ Finding của ca & qua ca tiếp',
  },
  { keys: 'Ctrl + Z / Ctrl + Y', desc: 'Hoàn tác / Làm lại chỉnh sửa BBox' },
  { keys: 'Delete / Backspace', desc: 'Xóa BBox đang được chọn' },
];

export function ShortcutsModal({ open, onClose }: ShortcutsModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      closedby="any"
      onClose={onClose}
      className="shortcuts-dialog m-auto w-[calc(100%-2rem)] max-w-lg rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-panel)] p-0 text-[var(--text-primary)] shadow-2xl"
    >
      <div className="px-5 py-3.5 border-b border-[var(--border-main)] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Keyboard aria-hidden="true" className="w-4 h-4 text-sky-500" />
          <h1 id={titleId} className="text-sm font-semibold">
            Phím tắt thao tác nhanh
          </h1>
        </div>
        <form method="dialog">
          <button
            type="submit"
            autoFocus
            aria-label="Đóng phím tắt"
            className="min-h-9 min-w-9 rounded-md flex items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--bg-control)]"
          >
            <X aria-hidden="true" className="w-4 h-4" />
          </button>
        </form>
      </div>
      <dl className="p-4 max-h-[70dvh] overflow-y-auto divide-y divide-[var(--border-main)]">
        {SHORTCUTS.map((shortcut) => (
          <div
            key={shortcut.keys}
            className="py-2 flex items-center justify-between gap-4"
          >
            <dt className="text-xs text-[var(--text-secondary)]">
              {shortcut.desc}
            </dt>
            <dd>
              <kbd className="px-2 py-1 rounded bg-[var(--bg-control)] border border-[var(--border-main)] font-mono text-[11px] text-[var(--accent-text)] whitespace-nowrap">
                {shortcut.keys}
              </kbd>
            </dd>
          </div>
        ))}
      </dl>
    </dialog>
  );
}
