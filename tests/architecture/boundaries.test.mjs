import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = fileURLToPath(new URL('../../src', import.meta.url));

async function importsIn(directory) {
  const imports = [];
  for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
    const filename = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      imports.push(...(await importsIn(filename)));
      continue;
    }
    if (!/\.[cm]?[jt]sx?$/.test(entry.name)) continue;
    const source = ts.createSourceFile(
      filename,
      await fs.readFile(filename, 'utf8'),
      ts.ScriptTarget.Latest,
      true
    );
    const clientEntry = source.statements.some(
      (statement) =>
        ts.isExpressionStatement(statement) &&
        ts.isStringLiteral(statement.expression) &&
        statement.expression.text === 'use client'
    );
    const visit = (node) => {
      const specifier =
        ts.isImportDeclaration(node) || ts.isExportDeclaration(node)
          ? node.moduleSpecifier
          : ts.isCallExpression(node) &&
              (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
                (ts.isIdentifier(node.expression) &&
                  node.expression.text === 'require'))
            ? node.arguments[0]
            : undefined;
      if (specifier && ts.isStringLiteral(specifier)) {
        const target = specifier.text.startsWith('@/')
          ? specifier.text.slice(2)
          : specifier.text.startsWith('.')
            ? path
                .relative(
                  root,
                  path.resolve(path.dirname(filename), specifier.text)
                )
                .replaceAll('\\', '/')
            : specifier.text;
        imports.push({
          file: path.relative(root, filename),
          target,
          clientEntry,
        });
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  return imports;
}

test('domain depends only on domain rules, shared data utilities and data types', async () => {
  const invalid = (await importsIn(path.join(root, 'domain'))).filter(
    ({ target }) =>
      !target.startsWith('domain/') &&
      !target.startsWith('shared/') &&
      !target.startsWith('lib/types/')
  );
  assert.deepEqual(invalid, []);
});

test('client modules access persistence through API boundaries', async () => {
  const imports = await importsIn(root);
  const modules = new Map();
  for (const entry of imports) {
    const file = normalizeModule(entry.file);
    const edges = modules.get(file) ?? [];
    edges.push(entry);
    modules.set(file, edges);
  }
  const visited = new Set();
  const invalid = [];
  const visit = (file) => {
    if (visited.has(file)) return;
    visited.add(file);
    for (const entry of modules.get(file) ?? []) {
      if (
        /^(server\/|db\/|db$|drizzle-orm|@neondatabase\/|node:|next\/headers$|server-only$)/.test(
          entry.target
        )
      )
        invalid.push(entry);
      const target = normalizeModule(entry.target);
      visit(modules.has(target) ? target : `${target}/index`);
    }
  };
  for (const entry of imports) {
    if (entry.clientEntry) visit(normalizeModule(entry.file));
  }
  assert.deepEqual(invalid, []);
});

function normalizeModule(file) {
  return file.replaceAll('\\', '/').replace(/\.[cm]?[jt]sx?$/, '');
}

test('server modules do not depend on presentation', async () => {
  const invalid = (await importsIn(path.join(root, 'server'))).filter(
    ({ target }) => /^(components\/|hooks\/|app\/)/.test(target)
  );
  assert.deepEqual(invalid, []);
});

test('repositories do not depend on application services', async () => {
  const invalid = (await importsIn(path.join(root, 'server'))).filter(
    ({ file, target }) =>
      file.endsWith('.repository.ts') &&
      /\.service(?:\.[cm]?[jt]sx?)?$/.test(target)
  );
  assert.deepEqual(invalid, []);
});

test('server code belongs to feature or shared persistence folders', async () => {
  const entries = await fs.readdir(path.join(root, 'server'), {
    withFileTypes: true,
  });
  assert.deepEqual(
    entries.filter((entry) => entry.isFile()).map((entry) => entry.name),
    []
  );
});

test('application services delegate SQL and file access to persistence', async () => {
  const invalid = (await importsIn(path.join(root, 'server'))).filter(
    ({ file, target }) =>
      file.endsWith('.service.ts') &&
      /^(db(?:\/|$)|drizzle-orm|@neondatabase\/|node:fs|server\/persistence\/postgres\/)/.test(
        target
      )
  );
  assert.deepEqual(invalid, []);
});

test('API routes access server features through services and cache policy', async () => {
  const invalid = (await importsIn(path.join(root, 'app', 'api'))).filter(
    ({ target }) =>
      /^(db(?:\/|$)|drizzle-orm|@neondatabase\/|node:fs)/.test(target) ||
      (target.startsWith('server/') && !/\.(service|cache)$/.test(target))
  );
  assert.deepEqual(invalid, []);
});

test('repositories do not depend on HTTP or framework cache policy', async () => {
  const invalid = (await importsIn(path.join(root, 'server'))).filter(
    ({ file, target }) =>
      file.endsWith('.repository.ts') &&
      (/^(next(?:\/|$)|react(?:\/|$))/.test(target) ||
        target.endsWith('.cache'))
  );
  assert.deepEqual(invalid, []);
});

test('shared data utilities do not depend on framework, presentation or storage', async () => {
  const invalid = (await importsIn(path.join(root, 'shared'))).filter(
    ({ target }) =>
      !target.startsWith('shared/') && !target.startsWith('lib/types/')
  );
  assert.deepEqual(invalid, []);
});

test('browser API clients do not depend on UI, hooks, framework or storage', async () => {
  const invalid = (await importsIn(path.join(root, 'client'))).filter(
    ({ target }) =>
      !target.startsWith('client/') && !target.startsWith('lib/types/')
  );
  assert.deepEqual(invalid, []);
});

test('hooks do not depend on components, routes or persistence', async () => {
  const invalid = (await importsIn(path.join(root, 'hooks'))).filter(
    ({ target }) =>
      /^(components\/|app\/|server\/|db(?:\/|$)|node:)/.test(target)
  );
  assert.deepEqual(invalid, []);
});

test('general utilities do not import higher application layers', async () => {
  const invalid = (await importsIn(path.join(root, 'lib'))).filter(
    ({ target }) =>
      /^(components\/|hooks\/|app\/|server\/|db(?:\/|$)|client\/)/.test(target)
  );
  assert.deepEqual(invalid, []);
});

test('components delegate HTTP calls to browser API clients', async () => {
  const invalid = [];
  const visitDirectory = async (directory) => {
    for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
      const filename = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        await visitDirectory(filename);
        continue;
      }
      if (!entry.name.endsWith('.tsx')) continue;
      const source = ts.createSourceFile(
        filename,
        await fs.readFile(filename, 'utf8'),
        ts.ScriptTarget.Latest,
        true
      );
      const visit = (node) => {
        if (
          ts.isCallExpression(node) &&
          ts.isIdentifier(node.expression) &&
          node.expression.text === 'fetch'
        )
          invalid.push(path.relative(root, filename));
        ts.forEachChild(node, visit);
      };
      visit(source);
    }
  };
  await visitDirectory(path.join(root, 'components'));
  assert.deepEqual(invalid, []);
});

test('domain rules contain no CSS class metadata', async () => {
  for (const file of await fs.readdir(path.join(root, 'domain'), {
    recursive: true,
  })) {
    if (!file.endsWith('.ts')) continue;
    const source = await fs.readFile(path.join(root, 'domain', file), 'utf8');
    assert.doesNotMatch(source, /\bclassName\s*[:?=]/, file);
  }
});

test('domain, utilities and tests keep source files inside feature folders', async () => {
  for (const directory of [
    path.join(root, 'domain'),
    path.join(root, 'lib'),
    path.resolve(root, '..', 'tests'),
  ]) {
    const entries = await fs.readdir(directory, { withFileTypes: true });
    assert.deepEqual(
      entries
        .filter((entry) => entry.isFile() && /\.[cm]?[jt]sx?$/.test(entry.name))
        .map((entry) => entry.name),
      [],
      directory
    );
  }
});

test('data contracts depend only on other data contracts', async () => {
  const invalid = (await importsIn(path.join(root, 'lib', 'types'))).filter(
    ({ target }) => !target.startsWith('lib/types/')
  );
  assert.deepEqual(invalid, []);
});

test('source modules have no circular imports', async () => {
  const imports = await importsIn(root);
  const graph = new Map();
  for (const { file, target } of imports) {
    const source = normalizeModule(file);
    const edges = graph.get(source) ?? new Set();
    edges.add(normalizeModule(target));
    graph.set(source, edges);
  }
  const visited = new Set();
  const active = new Set();
  const visit = (file, trail) => {
    assert.equal(
      active.has(file),
      false,
      `Circular import: ${[...trail, file].join(' -> ')}`
    );
    if (visited.has(file)) return;
    active.add(file);
    for (const target of graph.get(file) ?? []) {
      const resolved = graph.has(target) ? target : `${target}/index`;
      if (graph.has(resolved)) visit(resolved, [...trail, file]);
    }
    active.delete(file);
    visited.add(file);
  };
  for (const file of graph.keys()) visit(file, []);
});
