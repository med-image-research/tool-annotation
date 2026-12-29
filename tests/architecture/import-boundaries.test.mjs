import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import ts from 'typescript';

const root = fileURLToPath(new URL('../../', import.meta.url));

async function sourceFile(relativePath) {
  const filename = path.resolve(root, relativePath);
  return ts.createSourceFile(
    filename,
    await fs.readFile(filename, 'utf8'),
    ts.ScriptTarget.Latest,
    true
  );
}

test('inference preparation and CLI options stay independent of IO and framework modules', async () => {
  const checked = new Set();
  const visit = async (relativePath) => {
    if (checked.has(relativePath)) return;
    checked.add(relativePath);
    const source = await sourceFile(relativePath);
    for (const statement of source.statements) {
      if (!ts.isImportDeclaration(statement)) continue;
      const specifier = statement.moduleSpecifier.text;
      assert.ok(specifier.startsWith('.'), `${relativePath} imports ${specifier}`);
      const target = path.resolve(path.dirname(source.fileName), specifier);
      const relativeTarget = path.relative(root, target).replaceAll('\\', '/');
      assert.ok(
        relativeTarget.startsWith('src/shared/') ||
          relativeTarget === 'scripts/lib/inference-results.mjs',
        `${relativePath} depends on ${relativeTarget}`
      );
      await visit(relativeTarget);
    }
  };
  await visit('scripts/lib/inference-source-preparation.mjs');
  await visit('scripts/lib/inference-sync-options.mjs');
});

test('the inference CLI delegates SQL queries to its repository', async () => {
  const source = await sourceFile('scripts/sync-inference-sources.mjs');
  const queries = [];
  const visit = (node) => {
    if (ts.isTaggedTemplateExpression(node)) queries.push(node.getText(source));
    ts.forEachChild(node, visit);
  };
  visit(source);
  assert.deepEqual(queries, []);
});
