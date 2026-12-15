'use client';

import { DOCTOR_BOX_THEME, getInferenceModelTheme } from '@/lib/canvas/themes';

interface ModelVisibilityControlsProps {
  models: string[];
  selectedModels: ReadonlySet<string>;
  onToggleModel: (model: string) => void;
}

export function ModelVisibilityControls({
  models,
  selectedModels,
  onToggleModel,
}: ModelVisibilityControlsProps) {
  return (
    <fieldset className="flex flex-wrap items-center gap-x-3 gap-y-0 text-xs">
      <legend className="sr-only">Chọn model để hiển thị khung gợi ý</legend>
      {models.map((model) => {
        const theme = getInferenceModelTheme(model);
        return (
          <label
            key={model}
            className="min-h-6 flex items-center gap-1.5 cursor-pointer text-[var(--text-primary)]"
            title={`Hiển thị khung ${model} cho finding đang chọn`}
          >
            <input
              type="checkbox"
              checked={selectedModels.has(model)}
              onChange={() => onToggleModel(model)}
              className="h-4 w-4 cursor-pointer"
              style={{ accentColor: theme.hex }}
            />
            <span
              aria-hidden="true"
              className="w-4 border-t-2"
              style={{
                borderColor: theme.hex,
                borderTopStyle: theme.borderStyle,
              }}
            />
            <span>{model}</span>
          </label>
        );
      })}
      <span
        className="ml-auto flex items-center gap-1.5 text-[var(--text-secondary)]"
        title="Khung bác sĩ chọn hoặc tự vẽ, có thể chỉnh sửa"
      >
        <span
          aria-hidden="true"
          className="w-4 border-t-2"
          style={{ borderColor: DOCTOR_BOX_THEME.hex }}
        />
        Bác sĩ
      </span>
    </fieldset>
  );
}
