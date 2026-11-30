'use client';

import { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { ABNORMALITY_OPTIONS } from '@/domain/abnormality';

interface FindingEditorProps {
  initialText: string;
  originalText: string;
  initialTag: string;
  onSave: (findingText: string, abnormalityTag: string) => void;
  onCancel: () => void;
}

export function FindingEditor({
  initialText,
  originalText,
  initialTag,
  onSave,
  onCancel,
}: FindingEditorProps) {
  const [draftText, setDraftText] = useState(initialText);
  const [draftTag, setDraftTag] = useState(initialTag);
  const canRestore = Boolean(originalText && draftText.trim() !== originalText.trim());

  const handleSave = () => {
    const trimmed = draftText.trim();
    if (trimmed) {
      onSave(trimmed, draftTag);
    } else {
      onCancel();
    }
  };

  return (
    <div className="space-y-2 pt-1" onClick={(e) => e.stopPropagation()}>
      <div className="flex items-center gap-2">
        <select
          value={draftTag}
          onChange={(e) => setDraftTag(e.target.value)}
          className="h-7 px-2 rounded-md bg-[var(--bg-subpanel)] border border-[var(--border-main)] text-[11px] font-medium text-[var(--text-primary)] focus:outline-none focus:border-sky-500"
        >
          {ABNORMALITY_OPTIONS.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>

        {canRestore && (
          <button
            type="button"
            onClick={() => setDraftText(originalText)}
            className="text-[11px] text-[var(--accent-text)] hover:underline flex items-center gap-1"
          >
            <RotateCcw className="w-3 h-3" />
            Khôi phục câu gốc
          </button>
        )}
      </div>

      <textarea
        value={draftText}
        onChange={(e) => setDraftText(e.target.value)}
        rows={2}
        className="w-full p-2 rounded-lg bg-[var(--bg-subpanel)] border border-[var(--border-strong)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-sky-500 resize-y"
      />

      <div className="flex items-center justify-end gap-1.5">
        <button
          type="button"
          onClick={onCancel}
          className="px-2.5 py-1 rounded-md text-[11px] bg-[var(--bg-control)] text-[var(--text-secondary)] border border-[var(--border-main)]"
        >
          Hủy
        </button>
        <button
          type="button"
          onClick={handleSave}
          className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-sky-600 text-white hover:bg-sky-500"
        >
          Lưu chỉnh sửa
        </button>
      </div>
    </div>
  );
}
