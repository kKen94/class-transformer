import type { AnyClass } from '../interfaces/index.js';

/**
 * An object of any shape, as the transformation reads and writes it: any key of an object reads as a value of any
 * type.
 */
export type AnyObject = Record<PropertyKey, unknown>;

/** Tells an object, or an array: a value that is not `null` and whose `typeof` is `object`. */
export function isObject(value: unknown): value is AnyObject {
  return typeof value === 'object' && value !== null;
}

/**
 * Tells a plain object: one whose prototype is `Object.prototype`, as `JSON.parse` and object literals make, or
 * `null`.
 */
export function isPlainObject(value: unknown): value is AnyObject {
  if (!isObject(value)) return false;
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

/**
 * The class of an object: the `constructor` of its prototype. An own property named `constructor`, which the data of
 * a plain object or of an instance may hold, never changes it.
 */
export function classOf(value: object): AnyClass | undefined {
  const prototype = Object.getPrototypeOf(value) as { constructor?: unknown } | null;
  const constructor = prototype?.constructor;
  return typeof constructor === 'function' ? (constructor as AnyClass) : undefined;
}

/** Tells the key of an element of an array: an integer from 0 to 2 ** 32 - 2, as `String` writes it. */
export function isArrayIndex(key: string): boolean {
  const index = Number(key);
  return Number.isInteger(index) && index >= 0 && index < 2 ** 32 - 1 && String(index) === key;
}

/** The key a value names on an object, as the `[]` operator reads it. */
export function toPropertyKey(key: unknown): PropertyKey {
  return typeof key === 'string' || typeof key === 'number' || typeof key === 'symbol' ? key : String(key);
}

/**
 * Defines an own property as `JSON.parse` and assignments make them, writable, enumerable and configurable: unlike an
 * assignment, it never runs a setter of the prototype chain, and a key such as `__proto__` stays a property.
 */
export function defineValue(object: object, key: PropertyKey, value: unknown): void {
  Object.defineProperty(object, key, { value, writable: true, enumerable: true, configurable: true });
}
