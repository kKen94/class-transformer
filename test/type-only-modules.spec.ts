import { posix } from 'node:path';
import { moduleReferencesOf, readSource, typeScriptFilesUnder } from './source-files';

// The files of src/interfaces hold types only, which leave no code in the JavaScript (naming.spec.ts). The modules of
// src/ refer to them with `import type` and `export type`, so that the builds load no empty module for them, and the
// root module re-exports them as types.
describe('the modules of types', () => {
  it('are imported and re-exported as types only', () => {
    const valueReferences: string[] = [];
    let checked = 0;
    for (const file of typeScriptFilesUnder('src')) {
      for (const { specifier, typeOnly, line } of moduleReferencesOf(readSource(file))) {
        if (specifier?.startsWith('.') !== true) continue;
        if (!posix.join(posix.dirname(file), specifier).startsWith('src/interfaces/')) continue;
        checked++;
        if (!typeOnly) valueReferences.push(`${file}:${line} ${specifier}`);
      }
    }

    expect(checked).toBeGreaterThan(0);
    expect(valueReferences).toEqual([]);
  });
});
