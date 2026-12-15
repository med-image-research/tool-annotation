import 'server-only';
import { cacheLife, cacheTag, revalidateTag } from 'next/cache';
import type { DatasetStats } from '@/lib/types/cases';
import { readDatasetStatsFromDb } from './persistence/dataset-stats.repository';

const DATASET_STATS_CACHE_TAG = 'dataset-stats';

export async function readCachedDatasetStats(
  modelFilter: string
): Promise<DatasetStats> {
  'use cache';
  cacheLife({ stale: 0, revalidate: 10, expire: 60 });
  cacheTag(DATASET_STATS_CACHE_TAG);
  return readDatasetStatsFromDb(modelFilter);
}

export function invalidateDatasetStats(): void {
  revalidateTag(DATASET_STATS_CACHE_TAG, { expire: 0 });
}
