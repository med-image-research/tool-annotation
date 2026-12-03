export type CanvasTool = 'select' | 'draw' | 'pan';

export interface SelectedBoxRef {
  findingId: string;
  boxIndex: number;
}

export interface SelectedAiBoxRef {
  inferenceId: number;
  boxIndex: number;
}

