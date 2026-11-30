'use client';

interface RawReportSectionProps {
  rawFindingText: string;
  rawImpressionText: string;
}

export function RawReportSection({
  rawFindingText,
  rawImpressionText,
}: RawReportSectionProps) {
  return (
    <div className="p-2.5 rounded-lg bg-[var(--bg-subpanel)] border border-[var(--border-main)] text-[11px] space-y-2 max-h-48 overflow-y-auto">
      {rawFindingText && (
        <div>
          <div className="font-semibold text-[var(--text-primary)] mb-0.5">
            Finding gốc:
          </div>
          <p className="whitespace-pre-line text-[var(--text-secondary)] leading-relaxed">
            {rawFindingText}
          </p>
        </div>
      )}
      {rawImpressionText && (
        <div className="pt-1.5 border-t border-[var(--border-main)]">
          <div className="font-semibold text-[var(--text-primary)] mb-0.5">
            Impression gốc:
          </div>
          <p className="whitespace-pre-line text-[var(--text-secondary)] leading-relaxed">
            {rawImpressionText}
          </p>
        </div>
      )}
    </div>
  );
}
