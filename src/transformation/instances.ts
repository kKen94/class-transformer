import type { AnyClass, ClassConstructor, ClassTransformOptions } from '../interfaces/index.js';
import { type AnyObject, classOf, isObject } from '../utils/index.js';
import { isURLClass, URLClass } from './built-in-values.js';

/** A collection that the transformation fills: an array, a `Set` or a `Map`. */
type Collection = unknown[] | Set<unknown> | Map<unknown, unknown>;

/**
 * Tells a value that `plainToInstance` can make instances of a class from: an object, null or undefined. `URL` and its
 * subclasses take only a URL, which they copy, and an array or a `Set` of values: no other object holds the string
 * that their constructor needs.
 */
function isInstanceSource(value: unknown, cls: AnyClass): boolean {
  if (value == null) return true;
  if (typeof value !== 'object') return false;
  if (!isURLClass(cls)) return true;
  return Array.isArray(value) || value instanceof Set || (URLClass !== undefined && value instanceof URLClass);
}

/**
 * Fails on a value that `plainToInstance` cannot make an instance of a class from: one that is neither an object nor
 * null nor undefined, and for `URL` and its subclasses any object but a URL, an array or a `Set`. The message tells
 * its type, never the value.
 *
 * @param value - The value given to `plainToInstance`, or an element of the array given to it.
 * @param cls - The class to make instances of.
 */
export function checkInstanceSource(value: unknown, cls: AnyClass): void {
  if (isInstanceSource(value, cls)) return;
  const source = typeof value === 'object' ? 'an object' : `a ${typeof value}`;
  const sources = isURLClass(cls) ? 'a URL, an array of URLs' : 'an object, an array of objects';
  throw new TypeError(
    `plainToInstance cannot make an instance of ${cls.name || 'a class'} from ${source}: give it ${sources}, null or ` +
      'undefined.',
  );
}

/**
 * Tells `Map` and its subclasses, whose instances the transformation makes from objects with their constructors, never
 * with `createInstance`: it fills them with entries, which an object made otherwise, such as with `Object.create`,
 * cannot hold.
 */
function isMapClass(cls: AnyClass): boolean {
  return cls === Map || cls.prototype instanceof Map;
}

/** How an error tells a value that `createInstance` returned: by its type, never the value itself. */
function described(value: unknown): string {
  if (value == null) return String(value);
  return isObject(value) ? 'another object' : `a ${typeof value}`;
}

/**
 * A new instance of a class: the one that the `createInstance` option builds from the object being transformed, or
 * else `new cls()`. What `createInstance` returns must be an object, or a `TypeError` names the class.
 *
 * @param options - The options of the transformation.
 * @param cls - The class.
 * @param source - The object being transformed into the instance.
 */
export function newInstance(options: ClassTransformOptions, cls: AnyClass, source: AnyObject): AnyObject {
  const { createInstance } = options;
  if (createInstance === undefined || isMapClass(cls)) return new (cls as new () => AnyObject)();
  const instance: unknown = createInstance(cls as ClassConstructor<object>, source);
  if (isObject(instance)) return instance;
  throw new TypeError(`createInstance returned ${described(instance)} for ${cls.name}: it must return an object.`);
}

/**
 * Tells a `Map` or a `Set` that `plainToInstance` is given with a class of its kind, `Map`, `Set` or a subclass of
 * them: the value holds the entries or the elements of the new instance, which are data.
 *
 * @param value - The value given to `plainToInstance`, or an element of the array given to it.
 * @param cls - The class given to `plainToInstance`.
 */
export function isCollectionOf(value: unknown, cls: AnyClass): value is Map<unknown, unknown> | Set<unknown> {
  if (value instanceof Map) return isMapClass(cls);
  return value instanceof Set && (cls === Set || cls.prototype instanceof Set);
}

/**
 * Tells a collection of the kind of a class, which the transformation can fill: an array, or an object that holds the
 * data of a `Set` or of a `Map`, which their `has` method reads. An object made with `Object.create` from the prototype
 * of a subclass holds no such data.
 */
function isKindOf(base: ArrayConstructor | SetConstructor | MapConstructor, value: unknown): value is Collection {
  if (base === Array) return Array.isArray(value);
  try {
    (base.prototype as { has: (this: unknown, key: unknown) => boolean }).has.call(value, undefined);
    return true;
  } catch {
    return false;
  }
}

/** The number of elements of an array, or of values or entries of a `Set` or a `Map`. */
function sizeOf(collection: Collection): number {
  return Array.isArray(collection) ? collection.length : collection.size;
}

/**
 * A new, empty collection of the class of an array, a `Set` or a `Map` that `instanceToInstance` copies. An array, a
 * `Set` and a `Map` give a new one. An instance of a subclass of them gives an instance of the same subclass, made as
 * the instances of classes are made: the one that the `createInstance` option builds from the collection, which must
 * be a new, empty collection of the same kind, or a `TypeError` names the class; or else `new cls()`. The copies of
 * the elements or entries would otherwise join the ones it holds, or the collection being copied itself.
 *
 * @param options - The options of the transformation.
 * @param value - The collection being copied.
 */
export function newCollection<T extends Collection>(options: ClassTransformOptions, value: T): T {
  const base = Array.isArray(value) ? Array : value instanceof Set ? Set : Map;
  const cls = classOf(value);
  if (cls === undefined || !(cls.prototype instanceof base)) return new (base as new () => Collection)() as T;
  const { createInstance } = options;
  if (createInstance === undefined) return new (cls as new () => T)();
  const instance: unknown = createInstance(cls as ClassConstructor<object>, value);
  const isCollection = instance !== value && isKindOf(base, instance);
  if (isCollection && sizeOf(instance) === 0) return instance as T;
  const returned =
    instance === value
      ? 'the collection being copied'
      : isCollection
        ? 'a collection that is not empty'
        : described(instance);
  const kind = base === Array ? 'array' : base.name;
  throw new TypeError(
    `createInstance returned ${returned} for ${cls.name}, a subclass of ${base.name}: it must return a new, empty ${kind}.`,
  );
}

/**
 * The descriptor of a property that an object has, as its own or through its prototype chain: the one of the nearest
 * object of the chain that has it.
 */
function getPropertyDescriptor(object: object, key: PropertyKey): PropertyDescriptor {
  return (
    Object.getOwnPropertyDescriptor(object, key) ?? getPropertyDescriptor(Object.getPrototypeOf(object) as object, key)
  );
}

/**
 * Tells whether a member of a new instance must be left as it is, when transforming to a class: a method, or an
 * accessor without a setter. A Map keeps its entries apart from its properties: a key such as "size" or "get" is not
 * a member of the Map.
 *
 * @param newValue - The new instance.
 * @param key - The name of the property.
 */
export function isProtectedMember(newValue: AnyObject, key: string): boolean {
  if (newValue instanceof Map) return false;
  const prototype: unknown = Object.getPrototypeOf(newValue);
  // Most properties are fields, which the prototype chain does not have: only its members need their descriptor.
  if (isObject(prototype) && key in prototype && !getPropertyDescriptor(prototype, key).set) return true;
  return newValue[key] instanceof Function;
}
