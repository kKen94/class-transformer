// Loads the package through its own exports, as the import and the require of a user do. Then bundles each entry for
// the browser, as the bundler of an application does, and packs the tarball that npm publish would upload: it checks
// the files of the tarball, the sizes of the tarball and of the bundles against the budget below, and runs Are the
// Types Wrong on the tarball.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { builtinModules, createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { build } from 'esbuild';
import * as esm from '@kken94/class-transformer';

// The size budget, in bytes. A change that makes the package bigger than this fails the check, so that the growth is
// a decision rather than a surprise: raise a number in the change that needs it, and say why in its pull request.
const BUDGET = {
  // The browser bundle of each entry with everything it exports, minified and gzipped, by entry of `exports`. Records,
  // the async transformations, naming policies, paths in @Expose and createInstance raised it from 6832 to 10143 bytes
  // (16 December 2026).
  bundles: { '.': 10_200 },
  // The tarball that npm publish uploads. The same features, with their modules, declarations and README sections,
  // raised it from 52048 to 81270 bytes (16 December 2026).
  tarball: 83_000,
};

const root = fileURLToPath(new URL('..', import.meta.url));
/** @type {{ name: string; exports: Record<string, unknown>; peerDependencies?: Record<string, string> }} */
const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));

const cjs = createRequire(import.meta.url)('@kken94/class-transformer');
/** @param {Record<string, unknown>} module - The namespace of one build. */
const names = module =>
  Object.keys(module)
    .filter(name => name !== 'default' && name !== 'module.exports')
    .sort()
    .join(', ');

if (names(esm) !== names(cjs)) {
  throw new Error(`The builds export different names.\nESM: ${names(esm)}\nCommonJS: ${names(cjs)}`);
}

/**
 * Fails with the message given unless the condition holds.
 *
 * @param {boolean} condition - What must hold.
 * @param {string} message - What went wrong otherwise.
 */
function check(condition, message) {
  if (!condition) throw new Error(message);
}

// The two builds are two copies of the library: each has a storage of its own over the metadata that every copy of
// the major version shares, plain data on the global object.
const SHARED_DATA_KEY = Symbol.for('@kken94/class-transformer.metadata-storage.v1');
/** @type {import('@kken94/class-transformer').ClassTransformerSharedData} */
const sharedData = Reflect.get(globalThis, SHARED_DATA_KEY);
check(
  Object.getPrototypeOf(sharedData) === Object.prototype && sharedData.version === 1,
  'The global object holds no shared data of version 1.',
);
check(esm.defaultMetadataStorage !== cjs.defaultMetadataStorage, 'The builds share the facade of the storage.');

// A class decorated through one build is transformed by the other, and clear() through either empties the data of
// both.
class Photo {}
class Album {
  /** @type {unknown} */
  photo;
}
esm.Type(() => Photo)(Album.prototype, 'photo');
check(sharedData.types.get(Album)?.get('photo') !== undefined, 'The ESM build keeps @Type out of the shared data.');
check(
  cjs.plainToInstance(Album, { photo: {} }).photo instanceof Photo,
  'The CommonJS build does not see the metadata of the ESM build.',
);
cjs.defaultMetadataStorage.clear();
check(sharedData.types.size === 0, 'clear() of the CommonJS build leaves the shared data.');
check(
  !(esm.plainToInstance(Album, { photo: {} }).photo instanceof Photo),
  'The ESM build keeps the metadata that the CommonJS build cleared.',
);

// Standard decorators keep their metadata on the class, which each build reads for itself: the @Transform of such a
// class applies once with either build, whichever transforms it first.
/** @type {DecoratorMetadataObject} */
const metadata = {};
/** @type {ClassFieldDecoratorContext} */
const context = {
  kind: 'field',
  name: 'title',
  static: false,
  private: false,
  metadata,
  access: { has: () => true, get: () => undefined, set: () => undefined },
  addInitializer: () => undefined,
};
esm.Transform(({ value }) => `${String(value)}!`)(undefined, context);
class Song {
  /** @type {unknown} */
  title;
}
Object.defineProperty(Song, Reflect.get(Symbol, 'metadata'), { value: metadata });
for (const build of [esm, cjs, esm]) {
  check(build.plainToInstance(Song, { title: 'Hey' }).title === 'Hey!', 'A build applies a @Transform twice.');
}

/**
 * An object nested `levels` levels deep.
 *
 * @param {number} levels - How many objects nest in each other.
 * @returns {object} The outermost object.
 */
function nested(levels) {
  let value = {};
  for (let level = 1; level < levels; level++) value = { child: value };
  return value;
}
// Each build takes a value nested as deep as the default of the maxDepth option, and stops one nested a level deeper
// with its own MaxDepthExceededError.
for (const [name, build] of /** @type {const} */ ([
  ['ESM', esm],
  ['CommonJS', /** @type {typeof esm} */ (cjs)],
])) {
  build.instanceToPlain(nested(64));
  /** @type {unknown} */
  let error;
  try {
    build.instanceToPlain(nested(65));
  } catch (thrown) {
    error = thrown;
  }
  if (!(error instanceof build.MaxDepthExceededError)) {
    throw new Error(`The ${name} build does not stop a value nested 65 levels deep with its MaxDepthExceededError.`, {
      cause: error,
    });
  }
}

/**
 * Fails the bundle on any module of Node.js, with or without the `node:` prefix: the code a browser loads must not
 * import one, even behind a check of the platform.
 *
 * @type {import('esbuild').Plugin}
 */
const noNodeModules = {
  name: 'no-node-modules',
  setup(build) {
    build.onResolve({ filter: /.*/ }, ({ path, importer }) =>
      path.startsWith('node:') || builtinModules.includes(path)
        ? { errors: [{ text: `${importer} imports ${path}, a module of Node.js that browsers do not have` }] }
        : undefined,
    );
  },
};

/**
 * Bundles an entry of the package for the browser, with everything it exports.
 *
 * @param {string} entry - The entry, as a key of `exports` such as `.`.
 * @returns {Promise<number>} The size of the bundle, minified and gzipped, in bytes.
 */
async function browserBundleSize(entry) {
  const specifier = manifest.name + entry.slice(1);
  try {
    const result = await build({
      stdin: { contents: `export * from '${specifier}';`, resolveDir: root, loader: 'js' },
      bundle: true,
      platform: 'browser',
      format: 'esm',
      minify: true,
      write: false,
      logLevel: 'silent',
      // The application installs the peer dependencies and bundles them anyway: they stay out of the budget.
      external: Object.keys(manifest.peerDependencies ?? {}),
      plugins: [noNodeModules],
    });
    return gzipSync(Buffer.concat(result.outputFiles.map(file => file.contents))).length;
  } catch (error) {
    // esbuild rejects with the list of its errors.
    const { errors } = /** @type {{ errors?: { text: string }[] }} */ (error);
    throw new Error(
      `The browser bundle of ${specifier} fails:\n${errors?.map(({ text }) => text).join('\n') ?? error}`,
      { cause: error },
    );
  }
}

const entries = Object.keys(manifest.exports).filter(entry => entry !== './package.json');
const budgeted = Object.keys(BUDGET.bundles);
if (entries.join() !== budgeted.join()) {
  throw new Error(
    `The size budget lists the entries ${budgeted.join(', ')}; package.json exports ${entries.join(', ')}.`,
  );
}
/** @type {string[]} */
const sizes = [];
for (const entry of entries) {
  const size = await browserBundleSize(entry);
  const budget = BUDGET.bundles[/** @type {keyof typeof BUDGET.bundles} */ (entry)];
  if (size > budget) {
    throw new Error(`The browser bundle of ${entry} is ${size} bytes gzipped, over its budget of ${budget}.`);
  }
  sizes.push(`${entry} ${size} bytes gzipped (budget ${budget})`);
}

// Under `npm publish --dry-run`, npm passes its dry-run setting to this script as npm_config_dry_run, and npm pack would
// then write no tarball. Turning it off packs the real file, into a folder that is removed at the end.
const env = { ...process.env, npm_config_dry_run: 'false' };
const folder = mkdtempSync(join(tmpdir(), 'class-transformer-pack-'));
try {
  /** @type {[{ filename: string; size: number; files: { path: string }[] }]} */
  const [pack] = JSON.parse(
    execFileSync('npm', ['pack', '--json', '--ignore-scripts', '--pack-destination', folder], {
      encoding: 'utf8',
      env,
    }),
  );
  const unexpected = pack.files.map(file => file.path).filter(path => /\.(spec|test)\.|\.map$/.test(path));
  if (unexpected.length > 0) throw new Error(`The tarball contains tests or source maps:\n${unexpected.join('\n')}`);
  if (pack.size > BUDGET.tarball) {
    throw new Error(`The tarball is ${pack.size} bytes, over its budget of ${BUDGET.tarball}.`);
  }

  const attw = fileURLToPath(new URL('../node_modules/.bin/attw', import.meta.url));
  execFileSync(attw, [join(folder, pack.filename)], { stdio: 'inherit', env });

  console.log(`Both builds export ${names(esm)}.`);
  console.log(`Browser bundles: ${sizes.join('; ')}.`);
  console.log(`The tarball has ${pack.files.length} files, ${pack.size} bytes (budget ${BUDGET.tarball}).`);
} finally {
  rmSync(folder, { recursive: true, force: true });
}
