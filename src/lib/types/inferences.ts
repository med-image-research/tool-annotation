import type { BoundingBox } from './geometry';

export interface PredictedBox {
  box: BoundingBox;
  confidence: number | null;
  label?: string;
}

export interface ModelInference {
  id: number;
  imageId: string;
  findingId: string | null;
  runBatchId: string;
  modelName: string;
  modelVersion: string;
  predictedFinding: string;
  predictedBoxes: PredictedBox[];
  isSelected: boolean;
  createdAt: string;
}
