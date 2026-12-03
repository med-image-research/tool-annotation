'use client';

import { extractInferenceLogMeta } from '@/domain/inferences';
import { getInferenceModelTheme } from '@/lib/colors';
import { formatCount, formatLatency } from '@/lib/format';
import type { ModelInference } from '@/lib/types';

export function FindingInferenceLog({ inferences }: { inferences: ModelInference[] }) {
  return (
    <div className="rounded-lg bg-[var(--bg-subpanel)] border border-[var(--border-main)] p-2 space-y-2 text-[10.5px]">
      {inferences.map((inf) => {
        const meta = extractInferenceLogMeta(inf);
        const theme = getInferenceModelTheme(inf.modelName);

        return (
          <div
            key={inf.id}
            className="space-y-1 not-first:pt-2 not-first:border-t not-first:border-[var(--border-main)]"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${theme.dotClass}`} />
                <span className="font-semibold text-[var(--text-primary)]">
                  {inf.modelName}
                </span>
              </div>
              <span className="font-mono text-[10px] text-[var(--text-primary)]">
                {inf.latencyMs !== null
                  ? `${formatLatency(inf.latencyMs)} (${formatCount(inf.latencyMs)} ms)`
                  : '—'}
              </span>
            </div>

            {(inf.runMeta?.gpu ||
              inf.runMeta?.quantization ||
              inf.runMeta?.batchSize !== undefined) && (
              <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] text-[var(--text-secondary)]">
                {inf.runMeta?.gpu && (
                  <span>
                    GPU: <strong className="font-mono text-[var(--text-primary)]">{inf.runMeta.gpu}</strong>
                  </span>
                )}
                {inf.runMeta?.quantization && (
                  <span>
                    Quant: <strong className="font-mono text-[var(--text-primary)]">{inf.runMeta.quantization}</strong>
                  </span>
                )}
                {inf.runMeta?.batchSize !== undefined && (
                  <span>
                    Batch size: <strong className="font-mono text-[var(--text-primary)]">{inf.runMeta.batchSize}</strong>
                  </span>
                )}
              </div>
            )}

            {meta.findingEn && (
              <p className="text-[10px] text-[var(--text-secondary)]">
                EN: <span className="text-[var(--text-primary)]">{meta.findingEn}</span>
              </p>
            )}

            {meta.confidenceMethod && (
              <p className="text-[10px] font-mono text-[var(--text-muted)] truncate">
                {meta.confidenceMethod}
              </p>
            )}

            {meta.rawText && (
              <pre className="rounded bg-[var(--bg-control)] border border-[var(--border-main)] px-2 py-1 text-[10px] font-mono text-[var(--text-secondary)] whitespace-pre-wrap break-all max-h-20 overflow-y-auto">
                {meta.rawText}
              </pre>
            )}
          </div>
        );
      })}
    </div>
  );
}
