export interface ImageLevels {
  blackPoint: number;
  whitePoint: number;
  gamma: number;
}

export interface ImageLevelsControls {
  modified: boolean;
  autoPending: boolean;
  autoError: string | null;
  autoDisabled: boolean;
  onCancelAuto: () => void;
  onAutoAdjust: () => void;
}
