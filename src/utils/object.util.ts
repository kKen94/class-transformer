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

/** The class of an object, from its `constructor` property, which a plain object may also have as data. */
export function classOf(value: AnyObject): AnyClass | undefined {
  const constructor = value.constructor;
  return typeof constructor === 'function' ? (constructor as AnyClass) : undefined;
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
