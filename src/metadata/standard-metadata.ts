import type { AnyClass, DecoratorEntry } from '../interfaces/index.js';

const SymbolWithMetadata = Symbol as SymbolConstructor & { metadata?: symbol };

// TypeScript attaches the metadata of standard decorators to a class only if Symbol.metadata exists, and Node.js 22
// to 26 do not define it. Babel and esbuild fall back to the same registered symbol.
const METADATA: symbol = (SymbolWithMetadata.metadata ??= Symbol.for('Symbol.metadata'));

/**
 * The key of the entries of this library in the decorator metadata of a class.
 */
const ENTRIES = Symbol.for('@kken94/class-transformer.decorator-entries.v1');

/** The fields an entry needs, by kind: the function of `@Type` and `@Transform`, and the options of all. */
const FUNCTION_OF_KIND: Readonly<Record<string, string | undefined>> = {
  type: 'typeFunction',
  transform: 'transformFn',
  expose: undefined,
  exclude: undefined,
};

function isObject(value: unknown): value is object {
  return typeof value === 'object' && value !== null;
}

/**
 * Tells an entry in the shape of version 1: a kind of this library, and metadata with a property name, options and,
 * for `@Type` and `@Transform`, a function. `@Expose` and `@Exclude` on the class itself have no property name.
 */
function isDecoratorEntry(value: unknown): value is DecoratorEntry {
  if (!isObject(value) || !('kind' in value) || !('metadata' in value)) return false;
  const { kind, metadata } = value;
  if (!isObject(metadata) || typeof kind !== 'string' || !Object.hasOwn(FUNCTION_OF_KIND, kind)) return false;
  const name: unknown = Reflect.get(metadata, 'propertyName');
  const functionField = FUNCTION_OF_KIND[kind];
  const isClassLevel = name === undefined && functionField === undefined;
  return (
    (typeof name === 'string' || isClassLevel) &&
    isObject(Reflect.get(metadata, 'options')) &&
    (functionField === undefined || typeof Reflect.get(metadata, functionField) === 'function')
  );
}

/**
 * Adds an entry to the decorator metadata of the class being defined. The storage reads the entries when it first
 * looks the class up.
 */
export function addStandardEntry(decorator: string, context: DecoratorContext, entry: DecoratorEntry): void {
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

/**
 * Tells whether a class has decorator metadata of its own. A class without it has no standard decorators, or is still
 * being defined: the metadata comes once its decorators have run.
 */
export function hasOwnMetadata(target: AnyClass): boolean {
  return Object.hasOwn(target, METADATA);
}

/**
 * The entries of this library in the decorator metadata of a class itself, not of its parents: the ones its standard
 * decorators added, or that another library wrote on a class it made. Undefined while the class has no decorator
 * metadata of its own. Entries in another shape throw a `TypeError`.
 */
export function getOwnEntries(target: AnyClass): readonly DecoratorEntry[] | undefined {
  if (!hasOwnMetadata(target)) return undefined;
  const metadata: unknown = Reflect.get(target, METADATA);
  if (!isObject(metadata) || !Object.hasOwn(metadata, ENTRIES)) return [];
  const entries: unknown = Reflect.get(metadata, ENTRIES);
  if (Array.isArray(entries) && entries.every(isDecoratorEntry)) return entries;
  throw new TypeError(
    `The decorator metadata of the class ${target.name} holds entries under ${String(ENTRIES)} that this version of ` +
      'class-transformer cannot read: use versions of the libraries released together.',
  );
}
