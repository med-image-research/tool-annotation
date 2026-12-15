import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const sourceRoot = fileURLToPath(new URL('../../src', import.meta.url));
const requirePackage = createRequire(import.meta.url);

export function createSourceLoader(overrides = {}) {
  const modules = new Map();

  function loadSource(filename) {
    let resolved = path.resolve(sourceRoot, filename);
    if (resolved.endsWith('.ts') && !fs.existsSync(resolved)) {
      const tsx = `${resolved}x`;
      const index = path.join(resolved.slice(0, -3), 'index.ts');
      resolved = fs.existsSync(tsx) ? tsx : index;
    }
    if (modules.has(resolved)) return modules.get(resolved).exports;
    const loadedModule = { exports: {} };
    modules.set(resolved, loadedModule);
    const { outputText } = ts.transpileModule(
      fs.readFileSync(resolved, 'utf8'),
      {
        compilerOptions: {
          target: ts.ScriptTarget.ES2022,
          module: ts.ModuleKind.CommonJS,
          jsx: ts.JsxEmit.ReactJSX,
          esModuleInterop: true,
        },
        fileName: resolved,
      }
    );
    const requireSource = (specifier) => {
      if (Object.hasOwn(overrides, specifier)) return overrides[specifier];
      if (specifier === 'server-only') return {};
      if (specifier.startsWith('@/')) {
        const source = path.resolve(sourceRoot, specifier.slice(2));
        return source.endsWith('.mjs')
          ? requirePackage(source)
          : loadSource(`${source}.ts`);
      }
      if (specifier.startsWith('.')) {
        return loadSource(
          path.resolve(path.dirname(resolved), `${specifier}.ts`)
        );
      }
      return requirePackage(specifier);
    };
    new Function('require', 'module', 'exports', outputText)(
      requireSource,
      loadedModule,
      loadedModule.exports
    );
    return loadedModule.exports;
  }
  return loadSource;
}
