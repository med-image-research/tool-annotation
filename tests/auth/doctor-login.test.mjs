import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createSourceLoader } from '../helpers/load-source.mjs';

test('login requires confirmation before reusing an existing name, including simultaneous first visits', async () => {
  const originalCwd = process.cwd();
  const originalUrl = process.env.DATABASE_URL;
  const directory = await fs.mkdtemp(
    path.join(os.tmpdir(), 'vixray-login-test-')
  );
  process.chdir(directory);
  delete process.env.DATABASE_URL;
  try {
    const { POST } = createSourceLoader()('app/api/auth/login/route.ts');
    const login = (data) =>
      POST(
        new Request('http://localhost/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        })
      );
    const first = await login({ displayName: '  Minh   Anh  ' });
    const firstBody = await first.json();
    assert.equal(firstBody.status, 'signed_in');
    assert.ok(first.headers.get('set-cookie')?.includes('HttpOnly'));

    const returning = await login({ displayName: 'MINH ANH' });
    assert.deepEqual(await returning.json(), {
      status: 'returning',
      displayName: 'Minh Anh',
    });
    assert.equal(returning.headers.get('set-cookie'), null);

    const resumed = await login({ displayName: 'minh anh', resume: true });
    assert.equal((await resumed.json()).user.id, firstBody.user.id);
    assert.ok(resumed.headers.get('set-cookie'));
    const other = await login({ displayName: 'Minh Anh 2' });
    assert.notEqual((await other.json()).user.id, firstBody.user.id);

    const simultaneous = await Promise.all([
      login({ displayName: 'New name' }),
      login({ displayName: 'NEW NAME' }),
    ]);
    const statuses = await Promise.all(
      simultaneous.map(async (response) => (await response.json()).status)
    );
    assert.deepEqual(statuses.sort(), ['returning', 'signed_in']);
    const returningResponse = simultaneous.find(
      (response) => !response.headers.has('set-cookie')
    );
    assert.ok(returningResponse);

    for (const data of [
      null,
      { userId: 'user1' },
      { displayName: ' ' },
      { displayName: 'Minh Anh', resume: 'true' },
    ]) {
      const invalid = await login(data);
      assert.equal(invalid.status, 400);
      assert.equal(invalid.headers.get('set-cookie'), null);
    }
  } finally {
    process.chdir(originalCwd);
    if (originalUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = originalUrl;
    assert.equal(path.dirname(directory), os.tmpdir());
    assert.ok(path.basename(directory).startsWith('vixray-login-test-'));
    await fs.rm(directory, { recursive: true, force: true });
  }
});
