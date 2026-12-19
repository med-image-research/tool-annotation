'use client';

import {
  DOCTOR_BOX_THEME,
  getInferenceModelTheme,
  type InferenceModelTheme,
} from '@/lib/canvas/themes';

export interface OverlayControls {
  models: readonly string[];
  selectedModels: ReadonlySet<string>;
  showDoctorBoxes: boolean;
  onToggleModel: (model: string) => void;
  onToggleDoctorBoxes: () => void;
}

function LayerToggle({
  label,
  theme,
  checked,
  onChange,
}: {
  label: string;
  theme: { hex: string; borderStyle?: InferenceModelTheme['borderStyle'] };
  checked: boolean;
  onChange: () => void;
}) {
  return (
    <label
      className="flex min-h-8 cursor-pointer items-center gap-1.5 rounded-md px-2 text-[var(--text-secondary)] hover:bg-[var(--bg-control-hover)] has-checked:text-[var(--text-primary)]"
      title={`Hiển thị khung ${label} cho finding đang chọn`}
    >
      <input
        type="checkbox"
        checked={checked}
        onChange={onChange}
        className="size-4 cursor-pointer accent-sky-700 dark:accent-cyan-400"
      />
      <span
        aria-hidden="true"
        className="w-4 border-t-2"
        style={{
          borderColor: theme.hex,
          borderTopStyle: theme.borderStyle ?? 'solid',
        }}
      />
      {label}
    </label>
  );
}

export function ModelVisibilityControls({
  models,
  selectedModels,
  showDoctorBoxes,
  onToggleModel,
  onToggleDoctorBoxes,
}: OverlayControls) {
  return (
    <fieldset className="flex min-w-0 flex-wrap items-center justify-end gap-x-0.5 text-xs">
      <legend className="sr-only">Hiển thị khung trên ảnh</legend>
      <LayerToggle
        label="Bác sĩ"
        theme={DOCTOR_BOX_THEME}
        checked={showDoctorBoxes}
        onChange={onToggleDoctorBoxes}
      />
      {models.map((model) => (
        <LayerToggle
          key={model}
          label={model}
          theme={getInferenceModelTheme(model)}
          checked={selectedModels.has(model)}
          onChange={() => onToggleModel(model)}
        />
      ))}
    </fieldset>
  );
}
