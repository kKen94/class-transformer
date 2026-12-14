// Loads the package through its own exports, as the import and the require of a user do, and checks the tarball.
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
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

const [pack] = JSON.parse(
  execFileSync('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], { encoding: 'utf8' })
);
const unexpected = pack.files.map(file => file.path).filter(path => /\.(spec|test)\.|\.map$/.test(path));
if (unexpected.length > 0) throw new Error(`The tarball contains tests or source maps:\n${unexpected.join('\n')}`);

console.log(`Both builds export ${names(esm)}; the tarball has ${pack.files.length} files, ${pack.size} bytes.`);
