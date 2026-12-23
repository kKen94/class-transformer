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
 * Tells whether a prototype is that of the plain objects: `null`, or the `Object.prototype` of a realm. Each realm,
 * such as a context of `node:vm` or a frame of a page, has one of its own, the only prototype that owns
 * `isPrototypeOf`. It has no prototype itself, which tells it at once from that of nearly every class.
 */
function isPlainPrototype(prototype: object | null): boolean {
  if (prototype === null || prototype === Object.prototype) return true;
  return Object.getPrototypeOf(prototype) === null && Object.hasOwn(prototype, 'isPrototypeOf');
}

/**
 * Tells a plain object: one whose prototype is the `Object.prototype` of any realm, as `JSON.parse`, object literals
 * and `structuredClone` make, or `null`.
 */
export function isPlainObject(value: unknown): value is AnyObject {
  return isObject(value) && isPlainPrototype(Object.getPrototypeOf(value) as object | null);
}

/**
 * Reads a property of an object, with the getters and the methods of its class, but without the members that every
 * object inherits: in `{}`, the values named `toString`, `constructor` and `__proto__` are missing.
 */
export function readProperty(object: AnyObject, key: PropertyKey): unknown {
  const value = object[key];
  // These members are functions, but for __proto__: any other value needs no search of the object that holds it.
  if ((typeof value !== 'function' && key !== '__proto__') || Object.hasOwn(object, key)) return value;
  let holder = Object.getPrototypeOf(object) as object | null;
  while (holder !== null && !Object.hasOwn(holder, key)) holder = Object.getPrototypeOf(holder) as object | null;
  return key === 'constructor' || isPlainPrototype(holder) ? undefined : value;
}

/**
 * The class of an object: the `constructor` of its prototype. An own property named `constructor`, which the data of a
 * plain object or of an instance may hold, never changes it. A plain object has none, and neither has one that only
 * inherits from a plain object.
 */
export function classOf(value: object): AnyClass | undefined {
  const prototype = Object.getPrototypeOf(value) as { constructor?: unknown } | null;
  if (prototype === null || isPlainPrototype(prototype)) return undefined;
  const { constructor } = prototype;
  return typeof constructor === 'function' && constructor !== Object ? constructor : undefined;
}

/** Tells whether a class is another one, or extends it, whatever `instanceof` answers for the other one. */
export function isOrExtends(cls: AnyClass, base: AnyClass): boolean {
  return cls === base || Object.prototype.isPrototypeOf.call(base.prototype as object, cls.prototype as object);
}

/** Tells the key of an element of an array: an integer from 0 to 2 ** 32 - 2, as `String` writes it. */
export function isArrayIndex(key: string): boolean {
  const index = Number(key);
  return Number.isInteger(index) && index >= 0 && index < 2 ** 32 - 1 && String(index) === key;
}

/**
 * The own enumerable keys of an object. The indices of an array are its elements, which are none of its properties:
 * only its other keys are, such as the fields of an instance of a subclass of `Array`. Its length is not enumerable.
 */
export function ownKeysOf(object: object): string[] {
  const keys = Object.keys(object);
  if (!Array.isArray(object)) return keys;
  // Object.keys lists the indices first, in ascending order: when the key of the last element is in its place, the
  // array has no holes, and its other keys follow its indices. A sparse array has its keys sorted out one by one.
  const { length } = object;
  return keys[length - 1] === String(length - 1) ? keys.slice(length) : keys.filter(key => !isArrayIndex(key));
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
