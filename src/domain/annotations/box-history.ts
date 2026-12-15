import type { BoundingBox } from '@/lib/types/geometry';

export interface BoxSnapshot {
  boxes: BoundingBox[];
  boxScores: (number | null)[];
}

export interface BoxHistoryEntry {
  imageId: string;
  findingId: string;
  previous: BoxSnapshot;
  next: BoxSnapshot;
}

export function createBoxHistoryEntry(
  imageId: string,
  findingId: string,
  previous: BoxSnapshot,
  next: BoxSnapshot
): BoxHistoryEntry {
  const copy = (snapshot: BoxSnapshot): BoxSnapshot => ({
    boxes: snapshot.boxes.map((box) => [...box] as BoundingBox),
    boxScores: snapshot.boxes.map(
      (_, index) => snapshot.boxScores[index] ?? null
    ),
  });
  return { imageId, findingId, previous: copy(previous), next: copy(next) };
}
