import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { neon } from '@neondatabase/serverless';
import {
  buildBlobUrl,
  loadAzureSasConfig,
  uploadBlobBytes,
} from './lib/azure-blob.mjs';
import { loadEnvVar } from './lib/env.mjs';
import {
  TRANSFORM_TO_ROTATE_FLIP,
  parseOrientationArgs,
  transformBoxXywh,
  transformBoxXyxy,
} from './lib/image-orientation.mjs';
import { MODEL_SOURCES } from './lib/inference-sources.mjs';

const execFileAsync = promisify(execFile);

async function transformLocalImage(filePath, transform, tempPath) {
  const rotateFlip = TRANSFORM_TO_ROTATE_FLIP[transform];
  const psScript = `
    $ErrorActionPreference = 'Stop'
    Add-Type -AssemblyName System.Drawing
    $src = [System.Drawing.Bitmap]::FromFile($env:IMG_SRC)
    try {
      $dst = New-Object System.Drawing.Bitmap($src)
      try {
        $dst.RotateFlip([System.Drawing.RotateFlipType]::${rotateFlip})
        $codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
        $ep = New-Object System.Drawing.Imaging.EncoderParameters(1)
        try {
          $ep.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter([System.Drawing.Imaging.Encoder]::Quality, 95L)
          $dst.Save($env:IMG_DST, $codec, $ep)
        } finally {
          $ep.Dispose()
        }
        Write-Output "$($src.Width)x$($src.Height)->$($dst.Width)x$($dst.Height)"
      } finally {
        $dst.Dispose()
      }
    } finally {
      $src.Dispose()
    }
  `;
  const { stdout } = await execFileAsync(
    'powershell',
    ['-NoProfile', '-Command', psScript],
    {
      windowsHide: true,
      env: { ...process.env, IMG_SRC: filePath, IMG_DST: tempPath },
    }
  );
  return stdout.trim();
}

async function readDbSnapshot(sql, imageIds) {
  const [rows, sigRows] = await sql.transaction(
    [
      sql`SELECT id, image_id, model_name, finding_id, predicted_boxes
          FROM model_inferences
          WHERE image_id = ANY(${imageIds}::text[])
          ORDER BY id`,
      sql`SELECT md5(COALESCE(jsonb_agg(to_jsonb(m) ORDER BY id), '[]'::jsonb)::text) AS signature
          FROM model_inferences m
          WHERE image_id = ANY(${imageIds}::text[])`,
    ],
    { isolationLevel: 'RepeatableRead', readOnly: true }
  );
  return { rows, signature: sigRows[0].signature };
}

async function readStagingPreview(transformMap) {
  const summaries = [];
  const loaded = [];
  for (const source of MODEL_SOURCES) {
    const absPath = path.resolve(source.resultsFile);
    const raw = await fs.readFile(absPath, 'utf8');
    const items = JSON.parse(raw);
    const isPretty = raw.slice(0, 200).includes('\n');
    const matches = items.filter((item) => transformMap.has(item.imageId));
    const boxesCount = matches.reduce(
      (sum, item) => sum + (Array.isArray(item.predictedBoxes) ? item.predictedBoxes.length : 0),
      0
    );
    summaries.push({
      modelName: source.modelName,
      file: source.resultsFile,
      targetRecords: matches.length,
      targetBoxes: boxesCount,
    });
    loaded.push({ source, absPath, items, isPretty, matches });
  }
  return { summaries, loaded };
}

async function updateStagingFiles(loaded, transformMap) {
  const results = [];
  for (const entry of loaded) {
    let updatedRecords = 0;
    let updatedBoxes = 0;
    for (const item of entry.items) {
      const transform = transformMap.get(item.imageId);
      if (!transform || !Array.isArray(item.predictedBoxes)) continue;
      item.predictedBoxes = item.predictedBoxes.map((box) =>
        transformBoxXywh(box, transform)
      );
      updatedRecords += 1;
      updatedBoxes += item.predictedBoxes.length;
    }
    const serialized = entry.isPretty
      ? `${JSON.stringify(entry.items, null, 2)}\n`
      : JSON.stringify(entry.items);
    const tmpPath = `${entry.absPath}.tmp`;
    await fs.writeFile(tmpPath, serialized, 'utf8');
    await fs.rename(tmpPath, entry.absPath);
    results.push({
      modelName: entry.source.modelName,
      file: entry.source.resultsFile,
      updatedRecords,
      updatedBoxes,
    });
  }
  return results;
}

async function updateDbBoxes(sql, dbSnapshot, transformMap, imageIds) {
  const updates = dbSnapshot.rows.map((row) => {
    const transform = transformMap.get(row.image_id);
    const origBoxes = Array.isArray(row.predicted_boxes)
      ? row.predicted_boxes
      : [];
    const nextBoxes = origBoxes.map((item) => ({
      ...item,
      box: transformBoxXyxy(item.box, transform, 4),
    }));
    return { id: row.id, predicted_boxes: nextBoxes };
  });

  await sql.transaction([
    sql`LOCK TABLE model_inferences IN EXCLUSIVE MODE`,
    sql`SELECT 1 / CASE WHEN (
          SELECT md5(COALESCE(jsonb_agg(to_jsonb(m) ORDER BY id), '[]'::jsonb)::text)
          FROM model_inferences m
          WHERE image_id = ANY(${imageIds}::text[])
        ) = ${dbSnapshot.signature} THEN 1 ELSE 0 END`,
    sql`UPDATE model_inferences m
        SET predicted_boxes = x.predicted_boxes
        FROM jsonb_to_recordset(${JSON.stringify(updates)}::jsonb)
          AS x(id bigint, predicted_boxes jsonb)
        WHERE m.id = x.id`,
  ]);

  const [verify] = await sql`
    SELECT COUNT(*)::int AS rows,
           COALESCE(SUM(jsonb_array_length(predicted_boxes)), 0)::int AS boxes
    FROM model_inferences
    WHERE image_id = ANY(${imageIds}::text[])`;
  const expectedBoxes = updates.reduce(
    (sum, item) => sum + item.predicted_boxes.length,
    0
  );
  if (verify.rows !== updates.length || verify.boxes !== expectedBoxes) {
    throw new Error(
      `DB update verification failed (got ${verify.rows} rows / ${verify.boxes} boxes, expected ${updates.length} / ${expectedBoxes}).`
    );
  }
  return verify;
}

async function writeOrientationBackup({
  plan,
  imageIds,
  localImagesDir,
  dbSnapshot,
  stagingLoaded,
}) {
  const backupDir = path.resolve(
    '.artifacts',
    'orientation-backups',
    new Date().toISOString().replace(/[:.]/g, '-')
  );
  const backupImagesDir = path.join(backupDir, 'images');
  await fs.mkdir(backupImagesDir, { recursive: true });

  for (const id of imageIds) {
    await fs.copyFile(
      path.join(localImagesDir, `${id}.jpg`),
      path.join(backupImagesDir, `${id}.jpg`)
    );
  }
  await Promise.all([
    fs.writeFile(
      path.join(backupDir, 'db-before.json'),
      JSON.stringify(dbSnapshot.rows, null, 2),
      { flag: 'wx' }
    ),
    fs.writeFile(
      path.join(backupDir, 'staging-before.json'),
      JSON.stringify(
        stagingLoaded.map((entry) => ({
          modelName: entry.source.modelName,
          file: entry.source.resultsFile,
          records: entry.matches,
        })),
        null,
        2
      ),
      { flag: 'wx' }
    ),
    fs.writeFile(
      path.join(backupDir, 'manifest.json'),
      JSON.stringify(
        { createdAt: new Date().toISOString(), plan, localImagesDir },
        null,
        2
      ),
      { flag: 'wx' }
    ),
  ]);
  return backupDir;
}

async function applyImageFixes(plan, localImagesDir, azureConfig) {
  const results = [];
  for (const { imageId, transform } of plan) {
    const fileName = `${imageId}.jpg`;
    const filePath = path.join(localImagesDir, fileName);
    const tempPath = `${filePath}.tmp.jpg`;
    const dimensions = await transformLocalImage(filePath, transform, tempPath);
    await fs.rename(tempPath, filePath);
    const bytes = await fs.readFile(filePath);
    const url = buildBlobUrl(azureConfig.base, azureConfig.query, fileName);
    await uploadBlobBytes(url, bytes, fileName);
    results.push({
      imageId,
      transform,
      dimensions,
      bytes: bytes.length,
      azureUploaded: true,
    });
  }
  return results;
}

async function main() {
  const { apply, plan } = parseOrientationArgs(process.argv.slice(2));
  const imageIds = plan.map((item) => item.imageId);
  const transformMap = new Map(plan.map((item) => [item.imageId, item.transform]));

  const localImagesDir =
    (await loadEnvVar('LOCAL_IMAGES_DIR')) ||
    path.resolve('..', '..', 'images');
  const databaseUrl = await loadEnvVar('DATABASE_URL');
  if (!databaseUrl) {
    throw new Error('DATABASE_URL not found in environment or .env.local.');
  }
  const azureConfig = await loadAzureSasConfig('w');
  const sql = neon(databaseUrl);

  const [dbSnapshot, staging] = await Promise.all([
    readDbSnapshot(sql, imageIds),
    readStagingPreview(transformMap),
  ]);

  for (const id of imageIds) {
    await fs.access(path.join(localImagesDir, `${id}.jpg`));
  }

  const dbBoxCount = dbSnapshot.rows.reduce(
    (sum, row) => sum + (Array.isArray(row.predicted_boxes) ? row.predicted_boxes.length : 0),
    0
  );

  console.log(
    JSON.stringify(
      {
        mode: apply ? 'apply' : 'preview',
        plan,
        localImagesDir,
        azureContainerBase: azureConfig.base,
        db: { targetRows: dbSnapshot.rows.length, targetBoxes: dbBoxCount },
        staging: staging.summaries,
      },
      null,
      2
    )
  );
  if (!apply) return;

  const backupDir = await writeOrientationBackup({
    plan,
    imageIds,
    localImagesDir,
    dbSnapshot,
    stagingLoaded: staging.loaded,
  });
  const imageResults = await applyImageFixes(plan, localImagesDir, azureConfig);
  const stagingResults = await updateStagingFiles(staging.loaded, transformMap);
  const dbAfter = await updateDbBoxes(sql, dbSnapshot, transformMap, imageIds);

  console.log(
    JSON.stringify({ backupDir, imageResults, stagingResults, dbAfter }, null, 2)
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
