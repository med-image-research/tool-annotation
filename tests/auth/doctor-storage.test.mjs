import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createSourceLoader } from '../helpers/load-source.mjs';

test('name-only local identities survive reload and concurrent first visits without seeded accounts', async () => {
  const originalCwd = process.cwd();
  const originalUrl = process.env.DATABASE_URL;
  const directory = await fs.mkdtemp(
    path.join(os.tmpdir(), 'vixray-doctors-test-')
  );
  process.chdir(directory);
  delete process.env.DATABASE_URL;
  try {
    const { createDoctorIfAbsent, findDoctorById } = createSourceLoader()(
      'server/auth/persistence/doctors.repository.ts'
    );
    const results = await Promise.all([
      createDoctorIfAbsent('Minh Anh'),
      createDoctorIfAbsent('MINH ANH'),
    ]);
    const [first, second] = results.map((result) => result.doctor);
    assert.equal(results.filter((result) => result.created).length, 1);
    assert.equal(first.id, second.id);
    assert.equal(first.reviewerSlot, null);
    assert.equal(first.role, 'reviewer');
    assert.equal(await findDoctorById('user1'), null);
    const reloaded = createSourceLoader()(
      'server/auth/persistence/doctors.repository.ts'
    );
    assert.equal(
      (await reloaded.findDoctorById(first.id)).displayName,
      'Minh Anh'
    );
    const { doctor: distinct } = await createDoctorIfAbsent('Other doctor');
    assert.notEqual(distinct.id, first.id);
    assert.equal(
      JSON.parse(
        await fs.readFile(
          path.join(directory, 'data/doctors-store.json'),
          'utf8'
        )
      ).length,
      2
    );
  } finally {
    process.chdir(originalCwd);
    if (originalUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = originalUrl;
    assert.equal(path.dirname(directory), os.tmpdir());
    assert.ok(path.basename(directory).startsWith('vixray-doctors-test-'));
    await fs.rm(directory, { recursive: true, force: true });
  }
});
