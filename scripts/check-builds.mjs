// Loads the package through its own exports, as the import and the require of a user do. Then packs the tarball that
// npm publish would upload, checks its files, and runs Are the Types Wrong on it.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esm from '@kken94/class-transformer';

const cjs = createRequire(import.meta.url)('@kken94/class-transformer');
const names = module =>
  Object.keys(module)
    .filter(name => name !== 'default' && name !== 'module.exports')
    .sort()
    .join(', ');

if (names(esm) !== names(cjs)) {
  throw new Error(`The builds export different names.\nESM: ${names(esm)}\nCommonJS: ${names(cjs)}`);
}
if (esm.defaultMetadataStorage !== cjs.defaultMetadataStorage) {
  throw new Error('The ESM and CommonJS builds do not share the metadata storage.');
}

// Under `npm publish --dry-run`, npm passes its dry-run setting to this script as npm_config_dry_run, and npm pack would
// then write no tarball. Turning it off packs the real file, into a folder that is removed at the end.
const env = { ...process.env, npm_config_dry_run: 'false' };
const folder = mkdtempSync(join(tmpdir(), 'class-transformer-pack-'));
try {
  const [pack] = JSON.parse(
    execFileSync('npm', ['pack', '--json', '--ignore-scripts', '--pack-destination', folder], { encoding: 'utf8', env })
  );
  const unexpected = pack.files.map(file => file.path).filter(path => /\.(spec|test)\.|\.map$/.test(path));
  if (unexpected.length > 0) throw new Error(`The tarball contains tests or source maps:\n${unexpected.join('\n')}`);

  const attw = fileURLToPath(new URL('../node_modules/.bin/attw', import.meta.url));
  execFileSync(attw, [join(folder, pack.filename)], { stdio: 'inherit', env });

  console.log(`Both builds export ${names(esm)}; the tarball has ${pack.files.length} files, ${pack.size} bytes.`);
} finally {
  rmSync(folder, { recursive: true, force: true });
}
