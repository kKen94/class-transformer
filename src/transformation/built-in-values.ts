import type { AnyClass } from '../interfaces/index.js';

/**
 * The `Buffer` class of Node.js, with the methods the transformer calls.
 */
interface BufferClass {
  new (...args: never): object;
  from(value: string, encoding: 'utf8'): object;
  from(value: ArrayLike<number>): object;
}

type AnyConstructor = abstract new (...args: never) => object;

/**
 * The `Buffer` class of Node.js. Browsers have none, and the transformer also runs in browsers.
 */
export const NodeBuffer: BufferClass | undefined = (globalThis as { Buffer?: BufferClass }).Buffer;

/**
 * The `URL` class of Node.js and of the web, with the members the transformer uses.
 */
export interface URLConstructor {
  new (url: string): { readonly href: string };
  /** Tells a string that the constructor parses without a base. Browsers released before the end of 2023 lack it. */
  readonly canParse?: (url: string) => boolean;
}

/**
 * The `URL` class of Node.js and of the web, which the ES2022 library of TypeScript does not declare.
 */
export const URLClass: URLConstructor | undefined = (globalThis as { URL?: URLConstructor }).URL;

/**
 * Tells `URL` and its subclasses, whose instances are made from a string: an object holds none of what their
 * constructor needs.
 */
export function isURLClass(type: unknown): type is URLConstructor {
  if (URLClass === undefined || typeof type !== 'function') return false;
  const prototype: unknown = type.prototype;
  return type === URLClass || prototype instanceof URLClass;
}

/**
 * The stream classes of Node.js and of the web. A stream can be neither copied nor walked, so values of these classes
 * are kept as they are. `process.getBuiltinModule` reads node:stream without importing it, so browsers, which have
 * no such module, load this file unchanged.
 */
const streamClasses: AnyConstructor[] = [
  (
    globalThis as { process?: { getBuiltinModule?(id: string): { Stream?: AnyConstructor } | undefined } }
  ).process?.getBuiltinModule?.('node:stream')?.Stream,
  ...['ReadableStream', 'WritableStream', 'TransformStream'].map(
    name => (globalThis as Record<string, unknown>)[name] as AnyConstructor | undefined,
  ),
].filter(type => typeof type === 'function');

/** The `slice` of every typed array, which copies; `Buffer` overrides it with one that does not. */
const sliceTypedArray = (Object.getPrototypeOf(Uint8Array.prototype) as { slice: (this: ArrayBufferView) => object })
  .slice;

/**
 * Copies binary data: an `ArrayBuffer`, a `DataView` or a typed array, which keeps its class. A `SharedArrayBuffer`
 * exists to be shared, so it is kept as it is. Anything else gives undefined.
 */
function copyBinary(value: object): object | undefined {
  if (ArrayBuffer.isView(value)) {
    return value instanceof DataView
      ? new DataView(value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength))
      : sliceTypedArray.call(value);
  }
  if (value instanceof ArrayBuffer) return value.slice(0);
  if (typeof SharedArrayBuffer === 'function' && value instanceof SharedArrayBuffer) return value;
  return undefined;
}

/** The classes of the objects that wrap a primitive, such as `new Number(5)`. */
const wrapperClasses = [Boolean, Number, String, BigInt, Symbol] as const;

/**
 * Copies an object that wraps a primitive, such as `new Number(5)`, which holds its primitive in no property: a new
 * wrapper of the same primitive. Anything else gives undefined, an object that only inherits from such a class too.
 */
function copyWrapper(value: object): object | undefined {
  const type = wrapperClasses.find(wrapperClass => value instanceof wrapperClass);
  if (type === undefined) return undefined;
  try {
    // The valueOf of the class throws on an object that holds no primitive of the class.
    return Object((type.prototype.valueOf as (this: object) => unknown).call(value)) as object;
  } catch {
    return undefined;
  }
}

/**
 * Tells a value of Temporal, such as a `Temporal.Instant` or a `Temporal.PlainDate`, by its `Symbol.toStringTag`,
 * which polyfills also set.
 */
function isTemporal(value: object): boolean {
  const tag: unknown = (value as { [Symbol.toStringTag]?: unknown })[Symbol.toStringTag];
  return typeof tag === 'string' && tag.startsWith('Temporal.');
}

/**
 * The copy of a built-in value that the transformation must not walk like an object, or the value itself when it is
 * kept: binary data, `URL` and `RegExp` objects and the objects that wrap a primitive are copied, streams and the
 * immutable values of Temporal are kept. Undefined for any other object.
 */
export function copyBuiltInValue(value: object): object | undefined {
  // Most values are plain objects, none of the classes below.
  if (Object.getPrototypeOf(value) === Object.prototype) return undefined;
  const binary = copyBinary(value);
  if (binary !== undefined) return binary;
  if (streamClasses.some(type => value instanceof type)) return value;
  if (URLClass !== undefined && value instanceof URLClass) return new URLClass(value.href);
  // A copy starts its matching from the start, as structuredClone does: lastIndex is not copied.
  if (value instanceof RegExp) return new RegExp(value.source, value.flags);
  if (isTemporal(value)) return value;
  return copyWrapper(value);
}

/**
 * Tells an array of bytes: integers from 0 to 255. The check stops at the first element that is not one, a hole of a
 * sparse array included.
 */
function isByteArray(value: unknown): value is number[] {
  if (!Array.isArray(value)) return false;
  // A hole reads as undefined, which ends the loop.
  for (const byte of value as unknown[]) {
    if (typeof byte !== 'number' || !Number.isInteger(byte) || byte < 0 || byte > 255) return false;
  }
  return true;
}

/**
 * Tells whether `@Type(() => Buffer)` converts a value into one `Buffer`: any value but an array or a `Set`, and an
 * array of bytes unless the property holds a collection, such as `Buffer[]`. The elements of any other array or `Set`
 * are converted one by one.
 */
export function isBufferSource(value: unknown, arrayType: unknown): boolean {
  if (value instanceof Set) return false;
  return !Array.isArray(value) || (!isCollectionClass(arrayType) && isByteArray(value));
}

/**
 * Tells the JSON form of a `Buffer`, which `JSON.stringify` writes: `{ type: 'Buffer', data: [...] }`, with bytes as
 * its data.
 */
function isBufferJson(value: unknown): value is { data: number[] } {
  return (
    typeof value === 'object' &&
    value !== null &&
    (value as { type?: unknown }).type === 'Buffer' &&
    isByteArray((value as { data?: unknown }).data)
  );
}

/**
 * Converts a value to a `Buffer`, for `@Type(() => Buffer)`. A `Buffer`, a typed array, a `DataView` or an
 * `ArrayBuffer` gives a copy of its bytes; a string, its bytes in UTF-8; an array of integers from 0 to 255, those
 * bytes; and the JSON form of a `Buffer`, `{ type: 'Buffer', data: [...] }`, the bytes of its data. Any other value
 * is left as it is, for the validation to reject: no value makes the transformation allocate more than the bytes it
 * holds.
 */
export function toBuffer(value: unknown, buffer: BufferClass): unknown {
  if (typeof value === 'string') return buffer.from(value, 'utf8');
  if (ArrayBuffer.isView(value)) return buffer.from(new Uint8Array(value.buffer, value.byteOffset, value.byteLength));
  if (value instanceof ArrayBuffer) return buffer.from(new Uint8Array(value));
  if (isByteArray(value)) return buffer.from(value);
  if (isBufferJson(value)) return buffer.from(value.data);
  return value;
}

/**
 * Tells whether `plainToInstance` converts primitive values into instances of a class: `String`, `Number`,
 * `Boolean`, `Date` and `Buffer` do. The instances of the other classes are objects, made from objects only.
 */
export function isConversionTarget(cls: unknown): boolean {
  return (
    cls === String || cls === Number || cls === Boolean || cls === Date || (cls !== undefined && cls === NodeBuffer)
  );
}

/**
 * Tells whether a class is `Array` or `Set`, or a subclass of one: a collection, which only an array or a `Set` can
 * fill.
 */
export function isCollectionClass(cls: unknown): cls is AnyClass {
  if (typeof cls !== 'function') return false;
  const prototype: unknown = cls.prototype;
  return cls === Array || cls === Set || prototype instanceof Array || prototype instanceof Set;
}

/**
 * Calls a function with each element of an array, in order, or with each value of a `Set`. Only the elements that an
 * array has are visited: a sparse array whose one element sits at index 4294967294 takes one call, not four billion.
 */
export function forEachElement(
  collection: readonly unknown[] | ReadonlySet<unknown>,
  callback: (element: unknown) => void,
): void {
  if (!Array.isArray(collection)) {
    for (const element of collection as ReadonlySet<unknown>) callback(element);
    return;
  }
  const array: readonly unknown[] = collection;
  const { length } = array;
  for (let index = 0; index < length; index++) {
    if (!Object.hasOwn(array, index)) {
      // A hole: from here on, visit the indices that the array has, which Object.keys lists first and in order.
      for (const key of Object.keys(array)) {
        const position = Number(key);
        if (position > index && position < length && String(position) === key) callback(array[position]);
      }
      return;
    }
    callback(array[index]);
  }
}

/** Adds a value at the end of an array, or to a `Set`. */
export function addTo(collection: unknown[] | Set<unknown>, value: unknown): void {
  if (collection instanceof Set) collection.add(value);
  else collection.push(value);
}
