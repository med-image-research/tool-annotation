import type { FindingReview } from '@/lib/types/findings';
import type { BoundingBox } from '@/lib/types/geometry';
import { boxEqual, boxesEqual } from '../annotations/bbox';
import { mapAbnormalityTag } from './abnormality';

export type ReviewDifference =
  'decision' | 'label' | 'text' | 'count' | 'geometry';

function normalizedText(text: string) {
  return text.normalize('NFC').trim().replace(/\s+/g, ' ');
}

// Drawing order is irrelevant. Near-duplicates may have several candidates,
// so reassign earlier matches when a later box needs the same candidate.
function sameRegions(a: BoundingBox[], b: BoundingBox[]): boolean {
  if (a.length !== b.length) return false;
  if (boxesEqual(a, b)) return true;
  if (a.length < 2) return false;
  const assigned = new Map<number, BoundingBox>();
  function match(box: BoundingBox, visited: Set<number>): boolean {
    return b.some((candidate, index) => {
      if (visited.has(index) || !boxEqual(box, candidate)) return false;
      visited.add(index);
      const previous = assigned.get(index);
      if (previous && !match(previous, visited)) return false;
      assigned.set(index, box);
      return true;
    });
  }
  return a.every((box) => match(box, new Set()));
}

export function reviewDifferences(
  a: FindingReview,
  b: FindingReview
): ReviewDifference[] {
  const differences: ReviewDifference[] = [];
  const left = mapAbnormalityTag(a.abnormalityTagSnapshot);
  const right = mapAbnormalityTag(b.abnormalityTagSnapshot);
  if (a.decision !== b.decision) differences.push('decision');
  if (left.tag !== right.tag) differences.push('label');
  if (
    normalizedText(a.findingTextSnapshot) !==
    normalizedText(b.findingTextSnapshot)
  )
    differences.push('text');
  if (left.status !== 'normal' && right.status !== 'normal') {
    if (a.boxesSnapshot.length !== b.boxesSnapshot.length)
      differences.push('count');
    else if (!sameRegions(a.boxesSnapshot, b.boxesSnapshot))
      differences.push('geometry');
  }
  return differences;
}

function intersectionOverUnion(a: BoundingBox, b: BoundingBox) {
  const width = Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0]));
  const height = Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
  const intersection = width * height;
  const area = (box: BoundingBox) => (box[2] - box[0]) * (box[3] - box[1]);
  const union = area(a) + area(b) - intersection;
  return union > 0 ? intersection / union : null;
}

export interface ReviewComparison {
  groups: FindingReview[][];
  differences: ReviewDifference[];
  completed: number;
  overlap: number | null;
}

export function groupOpinions(opinions: FindingReview[]) {
  const groups: FindingReview[][] = [];
  const differences = new Set<ReviewDifference>();
  for (const review of opinions) {
    if (review.decision === 'draft') {
      groups.push([review]);
      continue;
    }
    const matching = groups.find(([first]) => {
      if (first.decision === 'draft') return false;
      const diff = reviewDifferences(first, review);
      for (const key of diff) differences.add(key);
      return diff.length === 0;
    });
    if (matching) matching.push(review);
    else groups.push([review]);
  }
  return { groups, differences: [...differences] };
}

export function compareOpinions(opinions: FindingReview[]): ReviewComparison {
  const { groups, differences } = groupOpinions(opinions);
  const completed = opinions.filter((r) => r.decision !== 'draft');
  const overlap =
    completed.length === 2 &&
    differences.includes('geometry') &&
    completed.every((r) => r.boxesSnapshot.length === 1)
      ? intersectionOverUnion(
          completed[0].boxesSnapshot[0],
          completed[1].boxesSnapshot[0]
        )
      : null;
  return {
    groups,
    differences,
    completed: completed.length,
    overlap,
  };
}

export function combinedNotes(group: FindingReview[]): string {
  const [first] = group;
  if (group.every((r) => r.note === first.note)) return first.note;
  return group
    .filter((r) => r.note.trim())
    .map((r) => `${r.displayName}: ${r.note}`)
    .join('\n');
}
