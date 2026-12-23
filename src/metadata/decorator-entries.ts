import type { AnyClass, DecoratorEntry } from '../interfaces/index.js';
import { getLegacyMember, getLegacyTarget, getPropertyName, isDecoratorContext } from '../utils/decorator.util.js';
import { isObject } from '../utils/index.js';
import { sharedData } from './shared-data.js';

const SymbolWithMetadata = Symbol as SymbolConstructor & { metadata?: symbol };

// TypeScript attaches the metadata of standard decorators to a class only if Symbol.metadata exists, and Node.js 22
// to 26 do not define it. Babel and esbuild fall back to the same registered symbol.
const METADATA: symbol = (SymbolWithMetadata.metadata ??= Symbol.for('Symbol.metadata'));

/** The key of the entries of this library in the decorator metadata of a class. */
const ENTRIES = Symbol.for('@kken94/class-transformer.decorator-entries.v2');

/** Where release 1.x keeps its metadata: four maps on the global object, and entries on the class. */
const RELEASE_1_DATA = Symbol.for('@kken94/class-transformer.metadata-storage.v1');
const RELEASE_1_MAPS = ['types', 'transforms', 'exposes', 'excludes'] as const;
const RELEASE_1_ENTRIES = Symbol.for('@kken94/class-transformer.decorator-entries.v1');

/** What an entry of each kind belongs to, a property, a class or either, and the function that it needs, if any. */
const SHAPE_OF_KIND: Readonly<Record<string, { on: 'member' | 'class' | 'any'; functionField?: string }>> = {
  type: { on: 'member', functionField: 'typeFunction' },
  transform: { on: 'member', functionField: 'transformFn' },
  expose: { on: 'any' },
  exclude: { on: 'any' },
  discriminator: { on: 'class' },
};

/**
 * Tells an entry in the shape of version 2: a kind of this library, and metadata with options, the function that the
 * kind needs, and the name of a property or, for an entry of the class itself, undefined.
 */
function isDecoratorEntry(value: unknown): value is DecoratorEntry {
  if (!isObject(value) || typeof value.kind !== 'string' || !isObject(value.metadata)) return false;
  const shape = Object.hasOwn(SHAPE_OF_KIND, value.kind) ? SHAPE_OF_KIND[value.kind] : undefined;
  if (shape === undefined) return false;
  const { on, functionField } = shape;
  const { propertyName, options } = value.metadata;
  const isPlaced = propertyName === undefined ? on !== 'member' : typeof propertyName === 'string' && on !== 'class';
  return (
    isPlaced &&
    isObject(options) &&
    (functionField === undefined || typeof value.metadata[functionField] === 'function')
  );
}

/**
 * Adds an entry to the decorator metadata of the class being defined. The entries are read when the class is first
 * looked up.
 */
function addStandardEntry(decorator: string, context: DecoratorContext, entry: DecoratorEntry): void {
  const metadata: DecoratorMetadataObject | undefined = context.metadata;
  if (metadata === undefined) {
    throw new TypeError(
      `@${decorator}() needs decorator metadata, which this compiler does not provide: use TypeScript 5.2 or later, ` +
        'or experimentalDecorators.',
    );
  }
  // The metadata object of a subclass inherits from the one of its parent: never add to the entries of the parent.
  const entries = Object.hasOwn(metadata, ENTRIES) ? metadata[ENTRIES] : undefined;
  if (Array.isArray(entries)) entries.push(entry);
  else metadata[ENTRIES] = [entry];
}

/** Adds an entry of a class to the shared data. */
function addSharedEntry(target: AnyClass, entry: DecoratorEntry): void {
  const entries = sharedData.entries.get(target);
  if (entries === undefined) sharedData.entries.set(target, [entry]);
  else entries.push(entry);
  sharedData.revision++;
}

/** The name that a decorator finds, by what it can decorate: that of a property, or undefined for a class. */
interface NameOn {
  member: string;
  any: string | undefined;
}

/**
 * Records an entry of a decorator where the decorator implementation in use keeps it.
 *
 * @param decorator - The name of the decorator, for its errors.
 * @param on - What the decorator applies to: `member` for the properties of a class, `any` for the class itself too.
 * @param target - The first argument that the decorator received.
 * @param key - The second argument that the decorator received.
 * @param toEntry - Makes the entry from the name of the property, undefined for a class.
 */
export function addDecoratorEntry<On extends keyof NameOn>(
  decorator: string,
  on: On,
  target: unknown,
  key: unknown,
  toEntry: (propertyName: NameOn[On]) => DecoratorEntry,
): void {
  if (isDecoratorContext(key)) {
    const isClass = on === 'any' && key.kind === 'class';
    const propertyName = isClass ? undefined : getPropertyName(decorator, key);
    addStandardEntry(decorator, key, toEntry(propertyName as NameOn[On]));
  } else {
    const place = on === 'any' ? getLegacyTarget(decorator, target, key) : getLegacyMember(decorator, target, key);
    addSharedEntry(place.target, toEntry(place.propertyName as NameOn[On]));
  }
}

/**
 * Tells whether a class has decorator metadata of its own. A class without it has no standard decorators, or is still
 * being defined: the metadata comes once its decorators have run.
 */
export function hasOwnMetadata(target: AnyClass): boolean {
  return Object.hasOwn(target, METADATA);
}

/** What the decorator metadata of a class itself, not of its parents, holds under a key; undefined for nothing. */
export function getOwnMetadata(target: AnyClass, key: symbol): unknown {
  const metadata: unknown = hasOwnMetadata(target) ? Reflect.get(target, METADATA) : undefined;
  return isObject(metadata) && Object.hasOwn(metadata, key) ? metadata[key] : undefined;
}

/** Tells a class that a decorator of release 1.x decorated, with either decorator implementation. */
function isOfRelease1(target: AnyClass): boolean {
  const data: unknown = Reflect.get(globalThis, RELEASE_1_DATA);
  if (isObject(data) && RELEASE_1_MAPS.some(name => data[name] instanceof Map && data[name].has(target))) return true;
  return getOwnMetadata(target, RELEASE_1_ENTRIES) !== undefined;
}

/**
 * The entries of a class itself, not of its parents, in the order its decorators were applied: those of the shared
 * data, then those of its decorator metadata. Its decorators wrote them, or another library that made the class.
 * Entries in another shape throw a `TypeError`, and so does a class decorated with release 1.x, whose metadata this one
 * cannot read: without the error, a property that its `@Exclude()` leaves out would go out.
 */
export function getEntries(target: AnyClass): readonly DecoratorEntry[] {
  if (isOfRelease1(target)) {
    throw new TypeError(
      `${target.name} is decorated with class-transformer 1.x, which this version cannot read: use one version of ` +
        '@kken94/class-transformer.',
    );
  }
  const lists: unknown[] = [sharedData.entries.get(target), getOwnMetadata(target, ENTRIES)];
  return lists.flatMap((entries = []) => {
    if (Array.isArray(entries) && entries.every(isDecoratorEntry)) return entries;
    throw new TypeError(
      `The class ${target.name} has decorator entries that this version of class-transformer cannot read: use versions ` +
        'of the libraries released together.',
    );
  });
}
