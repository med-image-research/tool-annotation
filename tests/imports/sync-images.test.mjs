import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { CLEANED_DATASET_FILENAME } from '../../src/shared/cleaned-dataset.mjs';

const execute = promisify(execFile);
const script = fileURLToPath(
  new URL('../../scripts/sync-csv-images.mjs', import.meta.url)
);

test('image sync CLI copies image_id files from multiline CSV and skips existing images', async () => {
  const directory = await fs.mkdtemp(
    path.join(os.tmpdir(), 'vixray-image-test-')
  );
  try {
    const sourceDirectory = path.join(directory, 'images');
    await fs.mkdir(sourceDirectory);
    await fs.mkdir(path.join(directory, 'data'));
    await fs.writeFile(path.join(sourceDirectory, 'VX-1.jpg'), 'first-image');
    await fs.writeFile(path.join(sourceDirectory, 'VX-2.jpg'), 'second-image');
    await fs.writeFile(
      path.join(directory, 'data', CLEANED_DATASET_FILENAME),
      'image_id,split,report\nVX-1,train,"first\nsecond"\nVX-2,test,plain\nVX-1,train,duplicate'
    );
    const options = {
      cwd: directory,
      env: { ...process.env, LOCAL_IMAGES_DIR: sourceDirectory },
      windowsHide: true,
    };
    const first = await execute(process.execPath, [script], options);
    assert.match(first.stdout, /Copied: 2, Already present: 0, Missing: 0/);
    assert.equal(
      await fs.readFile(
        path.join(directory, 'public', 'xrays', 'VX-1.jpg'),
        'utf8'
      ),
      'first-image'
    );
    const second = await execute(process.execPath, [script], options);
    assert.match(second.stdout, /Copied: 0, Already present: 2, Missing: 0/);
  } finally {
    assert.equal(path.dirname(directory), os.tmpdir());
    assert.ok(path.basename(directory).startsWith('vixray-image-test-'));
    await fs.rm(directory, { recursive: true, force: true });
  }
});
