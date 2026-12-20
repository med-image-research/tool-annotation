import { CLEANED_DATASET_FILENAME } from '../src/shared/cleaned-dataset.mjs';
import { getCsvImageIds } from '../src/shared/csv.mjs';
import { loadEnvVar } from './lib/env.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';

const csvPath = path.join(process.cwd(), 'data', CLEANED_DATASET_FILENAME);
const targetDir = path.join(process.cwd(), 'public', 'xrays');

async function main() {
  const csv = await fs.readFile(csvPath, 'utf-8');
  const imageIds = getCsvImageIds(csv);
  const sourceDir = await loadEnvVar('LOCAL_IMAGES_DIR') || path.resolve('..', '..', 'images');

  await fs.mkdir(targetDir, { recursive: true });
  let copied = 0;
  let skipped = 0;
  let missing = 0;

  for (const id of imageIds) {
    const src = path.join(sourceDir, `${id}.jpg`);
    const dst = path.join(targetDir, `${id}.jpg`);
    try {
      await fs.access(dst);
      skipped++;
      continue;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    try {
      await fs.copyFile(src, dst);
      copied++;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      missing++;
      console.warn(`Missing source image: ${src}`);
    }
  }

  console.log(`Synced ${imageIds.length} CSV images -> ${targetDir}`);
  console.log(`Copied: ${copied}, Already present: ${skipped}, Missing: ${missing}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
