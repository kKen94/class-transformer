// Loads the package through its own exports, as the import and the require of a user do. Then bundles each entry for
// the browser, as the bundler of an application does, and packs the tarball that the release publishes (pack.mjs): it
// checks the files of the tarball, the sizes of the tarball and of the bundles against the budget below, and runs Are
// the Types Wrong on the tarball. A project then installs the tarball, as an application does, with the allowScripts of
// npm: the manifest it gets has no install scripts.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { builtinModules, createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { build } from 'esbuild';
import * as esm from '@kken94/class-transformer';
import { INSTALL_SCRIPTS, installTarball, pack } from './pack.mjs';

// The size budget, in bytes. A change that makes the package bigger than this fails the check, so that the growth is
// a decision rather than a surprise: raise a number in the change that needs it, and say why in its pull request.
const BUDGET = {
  // The browser bundle of each entry with everything it exports, minified and gzipped, by entry of `exports`. Records,
  // the async transformations, naming policies, paths in @Expose and createInstance raised it from 6832 to 10143 bytes;
  // the conversions to strings and URLs, the copies of collections that keep their class, the Maps and Sets given to
  // plainToInstance and the strategy that subclasses inherit, to 10456 bytes (16 December 2026); the subclasses of URL,
  // the URLs that plainToInstance takes and the new, empty collections that createInstance must return, to 10640 bytes
  // (17 December 2026); the copies of the subclasses of Array, Set, Map, Date and URL that keep their class and their
  // own properties, the check of the copies of dates and URLs, and the conversions of the subclasses of Date, to 11428
  // bytes (22 December 2026); several @Expose on a property, the groups and versions of @Exclude, the direction option,
  // findPlainPlace and the refusal of the classes that 1.x decorated, to 11602 bytes, the values of other libraries,
  // @Discriminator and its error, the types chosen by the value and the two lookups that tell the class of a value, to
  // 15212 bytes, the conditions of @Exclude, the context, the null and unset fields that instances go without and the
  // functions that plain objects go without, to 15636 bytes, and the defaults that instances keep and the conversions
  // of bigints, to 15703 bytes, and the errors that say where a discriminator is declared and what to do, the promises
  // on the way of a path and the views of a class kept for several groups, to 16256 bytes, and the values that a copy
  // would break and the properties that the toJSON of a model gives, to 16595 bytes (23 December 2026).
  bundles: { '.': 16_650 },
  // The tarball that npm publish uploads. The same features, with their modules, declarations and README sections,
  // raised it from 52048 to 81270 bytes, the later ones, with their documentation, to 84691 bytes, the subclasses of
  // URL and the checks of plainToInstance and createInstance, with theirs, to 86260 bytes (17 December 2026), the
  // copies of the subclasses of the built-in classes and the conversions of the subclasses of Date, with theirs, to
  // 93595 bytes (22 December 2026), several @Expose on a property, the direction option and findPlainPlace, with
  // theirs, to 97700 bytes, the values of other libraries, @Discriminator and the types chosen by the value, with
  // theirs, to 124960 bytes, the conditions of @Exclude, the context and the null, unset and function values left out,
  // with theirs, to 131042 bytes, and the defaults that instances keep and the conversions of bigints, with theirs, to
  // 132387 bytes. The JavaScript without its comments, which build.mjs leaves to the declarations, brought it down to
  // 110043 bytes, and the values that a copy would break and the properties that the toJSON of a model gives, with
  // theirs, raised it to 111735 bytes. The README is now a front page, whose sections are the guides of docs/, which the
  // tarball leaves out: 86535 bytes (23 December 2026). The two builds of the executor sit side by side in the
  // tarball: it grows by 2 KB more when one reaches the 32 KiB window of gzip, which then no longer reaches back to the
  // other.
  tarball: 86_700,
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
// the library shares, plain data on the global object.
const SHARED_DATA_KEY = Symbol.for('@kken94/class-transformer.metadata-storage.v2');
/** @type {import('@kken94/class-transformer').ClassTransformerSharedData} */
const sharedData = Reflect.get(globalThis, SHARED_DATA_KEY);
check(
  Object.getPrototypeOf(sharedData) === Object.prototype && sharedData.version === 2,
  'The global object holds no shared data of version 2.',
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
esm.Expose({ name: 'cover', toPlainOnly: true })(Album.prototype, 'photo');
esm.Expose({ name: 'image', toClassOnly: true })(Album.prototype, 'photo');
check(sharedData.entries.get(Album)?.length === 3, 'The ESM build keeps its decorators out of the shared data.');
const album = cjs.plainToInstance(Album, { image: {} });
check(album.photo instanceof Photo, 'The CommonJS build does not see the @Type of the ESM build.');
check(
  Object.keys(cjs.instanceToPlain(album)).join() === 'cover',
  'The CommonJS build does not see the two @Expose that the ESM build gave to one property.',
);
cjs.defaultMetadataStorage.clear();
check(!sharedData.entries.has(Album), 'clear() of the CommonJS build leaves the shared data.');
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
 * Runs a transformation that must fail.
 *
 * @param {() => unknown} run - The transformation.
 * @returns {unknown} What it throws; undefined when it throws nothing.
 */
function errorOf(run) {
  try {
    run();
  } catch (error) {
    return error;
  }
  return undefined;
}

// A class that one build gives a discriminator names its subclasses in the other, whose errors are instances of the
// classes of both: an application may load both builds, and catch with the class of either.
class Animal {}
class Dog extends Animal {}
esm.Discriminator({ property: 'type', subTypes: () => [{ name: 'dog', value: Dog }] })(Animal);
check(
  cjs.plainToInstance(Animal, { type: 'dog' }) instanceof Dog && cjs.instanceToPlain(new Dog()).type === 'dog',
  'The CommonJS build does not see the @Discriminator of the ESM build.',
);
const unknownName = errorOf(() => cjs.plainToInstance(Animal, { type: 'cat' }));
check(
  unknownName instanceof cjs.DiscriminatorError && unknownName instanceof esm.DiscriminatorError,
  'The DiscriminatorError of the CommonJS build is no instance of the one of the ESM build.',
);

// The condition that one build gives to an @Exclude is asked by the other, with the context that its caller gives.
class User {
  name = 'Ada';
  phone = '1';
}
esm.Exclude({ if: ({ context }) => context !== 'admin', toPlainOnly: true })(User.prototype, 'phone');
/** @param {string} context - The context option of the transformation. */
const keysFor = context => Object.keys(cjs.instanceToPlain(new User(), { context })).join();
check(
  keysFor('guest') === 'name' && keysFor('admin') === 'name,phone',
  'The CommonJS build does not ask the condition that the ESM build gave to an @Exclude.',
);
check(
  cjs.defaultMetadataStorage.findPlainPlace(User, 'phone', cjs.TransformationType.CLASS_TO_PLAIN).conditional === true,
  'The CommonJS build does not tell a property with a condition of the ESM build.',
);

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
// with a MaxDepthExceededError, which the class of the other build recognizes too.
for (const [name, build] of /** @type {const} */ ([
  ['ESM', esm],
  ['CommonJS', /** @type {typeof esm} */ (cjs)],
])) {
  build.instanceToPlain(nested(64));
  const error = errorOf(() => build.instanceToPlain(nested(65)));
  if (!(error instanceof esm.MaxDepthExceededError && error instanceof cjs.MaxDepthExceededError)) {
    throw new Error(`The ${name} build does not stop a value nested 65 levels deep with a MaxDepthExceededError.`, {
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

// The tarball goes into a folder that is removed at the end.
const folder = mkdtempSync(join(tmpdir(), 'class-transformer-pack-'));
try {
  const packed = pack(folder);
  const tarball = join(folder, packed.filename);
  const unexpected = packed.files.map(file => file.path).filter(path => /\.(spec|test)\.|\.map$/.test(path));
  if (unexpected.length > 0) throw new Error(`The tarball contains tests or source maps:\n${unexpected.join('\n')}`);
  if (packed.size > BUDGET.tarball) {
    throw new Error(`The tarball is ${packed.size} bytes, over its budget of ${BUDGET.tarball}.`);
  }
  const installed = installTarball(tarball);
  const scripts = INSTALL_SCRIPTS.filter(script => installed.manifest.scripts?.[script] !== undefined);
  check(scripts.length === 0, `The packed manifest has the install scripts ${scripts.join(', ')}.`);

  const attw = fileURLToPath(new URL('../node_modules/.bin/attw', import.meta.url));
  execFileSync(attw, [tarball], { stdio: 'inherit' });

  console.log(`Both builds export ${names(esm)}.`);
  console.log(`Browser bundles: ${sizes.join('; ')}.`);
  console.log(`The tarball has ${packed.files.length} files, ${packed.size} bytes (budget ${BUDGET.tarball}).`);
  console.log(
    installed.allowScripts
      ? 'A project installs it under --strict-allow-scripts: its manifest has no install scripts.'
      : 'A project installs it: its manifest has no install scripts. This npm has no allowScripts to check it with.',
  );
} finally {
  rmSync(folder, { recursive: true, force: true });
}
