// Writes a project that installs the packed package as an application does, for the checks of CI that need one: the
// type check of the README examples and of every entry with each supported version of TypeScript, in both decorator
// implementations, and the smoke tests that import and require every entry on the oldest supported Node.js, on Bun and
// on Deno. Run it after `npm run build`:
//
//   node scripts/create-consumer.mjs <folder>
//
// Then, in the folder: `npx --no -- tsc -p tsconfig.standard.json`, `npx --no -- tsc -p tsconfig.experimental.json`,
// `node smoke.mjs` and `node smoke.cjs`.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { COMPILER_OPTIONS, PRELUDE, readExamples } from './readme-examples.mjs';

const [target] = process.argv.slice(2);
if (target === undefined) throw new Error('Usage: node scripts/create-consumer.mjs <folder>');
const folder = resolve(target);
const root = fileURLToPath(new URL('..', import.meta.url));
/** @type {{ name: string; exports: Record<string, unknown>; devDependencies: Record<string, string> }} */
const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const entries = Object.keys(manifest.exports)
  .filter(entry => entry !== './package.json')
  .map(entry => manifest.name + entry.slice(1));

mkdirSync(join(folder, 'examples'), { recursive: true });
/** @type {[{ filename: string }]} */
const [pack] = JSON.parse(
  execFileSync('npm', ['pack', '--json', '--ignore-scripts', '--pack-destination', folder], {
    cwd: root,
    encoding: 'utf8',
  }),
);

/**
 * Writes a file of the project.
 *
 * @param {string} path - The path of the file in the project.
 * @param {string} text - Its content.
 */
const write = (path, text) => writeFileSync(join(folder, path), text);

write(
  'package.json',
  `${JSON.stringify(
    {
      name: 'consumer',
      private: true,
      type: 'module',
      dependencies: {
        [manifest.name]: `file:./${pack.filename}`,
        // An example of the README imports it, for the features of experimentalDecorators that need it.
        'reflect-metadata': manifest.devDependencies['reflect-metadata'],
      },
    },
    null,
    2,
  )}\n`,
);
for (const [mode, compilerOptions] of Object.entries(COMPILER_OPTIONS)) {
  write(
    `tsconfig.${mode}.json`,
    `${JSON.stringify({ compilerOptions, include: ['*.ts', 'examples/*.ts'] }, null, 2)}\n`,
  );
}
write('prelude.d.ts', PRELUDE);
for (const { line, code } of readExamples(join(root, 'README.md'))) {
  write(`examples/line-${line}.ts`, `${code}\nexport {};\n`);
}
write(
  'entries.ts',
  `${entries.map((entry, index) => `import * as entry${index} from '${entry}';\n`).join('')}` +
    `export const entries: object[] = [${entries.map((_, index) => `entry${index}`).join(', ')}];\n`,
);

// The smoke tests run on Node.js, Bun and Deno alike. The metadata given through one build reaches the other.
const runtime =
  'const runtime = globalThis.Bun ? `Bun ${Bun.version}` : globalThis.Deno ? `Deno ${Deno.version.deno}` : `Node.js ${process.version}`;\n';
const check = `class User {}
// A member decorator called as experimentalDecorators calls it: on the prototype, with the name of the property.
other.Exclude()(User.prototype, 'password');
const plain = own.instanceToPlain(Object.assign(new User(), { name: 'Ada', password: 'secret' }));
if (JSON.stringify(plain) !== '{"name":"Ada"}') throw new Error(\`instanceToPlain returned \${JSON.stringify(plain)}\`);
if (!(own.plainToInstance(User, { name: 'Ada' }) instanceof User)) throw new Error('plainToInstance made no User');
`;
write(
  'smoke.mjs',
  `import { createRequire } from 'node:module';\n${runtime}` +
    `const require = createRequire(import.meta.url);\n` +
    `for (const entry of ${JSON.stringify(entries)}) {\n  await import(entry);\n  require(entry);\n}\n` +
    `const own = await import('${manifest.name}');\nconst other = require('${manifest.name}');\n${check}` +
    `console.log(\`\${runtime}: the import of every entry works.\`);\n`,
);
write(
  'smoke.cjs',
  `${runtime}for (const entry of ${JSON.stringify(entries)}) require(entry);\n` +
    `const own = require('${manifest.name}');\nconst other = own;\n${check}` +
    `console.log(\`\${runtime}: the require of every entry works.\`);\n`,
);

execFileSync('npm', ['install', '--ignore-scripts', '--no-audit', '--no-fund'], { cwd: folder, stdio: 'inherit' });
console.log(`The project in ${folder} installs ${pack.filename}.`);
