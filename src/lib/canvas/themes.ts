export interface DoctorBoxTheme {
  hex: string;
  fill: string;
  fillStrong: string;
}

export const DOCTOR_BOX_THEME: DoctorBoxTheme = {
  hex: '#F59E0B',
  fill: 'rgba(245, 158, 11, 0.04)',
  fillStrong: 'rgba(245, 158, 11, 0.12)',
};

export interface InferenceModelTheme {
  hex: string;
  fill: string;
  borderStyle: 'dashed' | 'dotted' | 'double';
}

const MODEL_THEMES: Record<string, InferenceModelTheme> = {
  CURE: {
    hex: '#A78BFA',
    fill: 'rgba(139, 92, 246, 0.07)',
    borderStyle: 'dashed',
  },
  MEDGROUNDER: {
    hex: '#22D3EE',
    fill: 'rgba(6, 182, 212, 0.07)',
    borderStyle: 'dotted',
  },
  RADVLM: {
    hex: '#34D399',
    fill: 'rgba(16, 185, 129, 0.07)',
    borderStyle: 'double',
  },
};
const FALLBACK_MODEL_THEME: InferenceModelTheme = {
  hex: '#94A3B8',
  fill: 'rgba(148, 163, 184, 0.07)',
  borderStyle: 'dashed',
};

export function getInferenceModelTheme(modelName: string): InferenceModelTheme {
  const normalized = modelName.trim().toUpperCase();
  const key = Object.keys(MODEL_THEMES).find((name) =>
    normalized.includes(name)
  );
  return key ? MODEL_THEMES[key] : FALLBACK_MODEL_THEME;
}
