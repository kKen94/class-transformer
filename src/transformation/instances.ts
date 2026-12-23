import type { AnyClass, ClassConstructor, ClassTransformOptions } from '../interfaces/index.js';
import { type AnyObject, classOf, isObject, ownKeysOf } from '../utils/index.js';
import { type AnyCollection, isCollectionClass } from './built-in-values.js';
import { isConversionTarget } from './conversions.js';
import type { Walk } from './object-writes.js';
import type { ValueType } from './value-types.js';

/** A collection that the transformation fills: an array, a `Set` or a `Map`. */
type Collection = unknown[] | Set<unknown> | Map<unknown, unknown>;

/**
 * Fails on a value that `plainToInstance` cannot make an instance of a class from: one that is neither an object nor
 * null nor undefined. The message tells its type, never the value.
 *
 * @param value - The value given to `plainToInstance`, or an element of the array given to it.
 * @param cls - The class to make instances of.
 */
export function checkInstanceSource(value: unknown, cls: AnyClass): void {
  if (value == null || typeof value === 'object') return;
  throw new TypeError(
    `plainToInstance cannot make an instance of ${cls.name || 'a class'} from a ${typeof value}: give it an object, ` +
      'an array of objects, null or undefined.',
  );
}

/**
 * Tells `Map` and its subclasses, whose instances the transformation fills with entries: those of a `Map`, or the
 * properties of an object.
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
 * A new instance of a class: the one of `newCollection` for `Map` and its subclasses; else the one that the
 * `createInstance` option builds from the object being transformed, which must be an object, or a `TypeError` names
 * the class; or else `new cls()`.
 *
 * @param options - The options of the transformation.
 * @param cls - The class.
 * @param source - The object being transformed into the instance.
 */
export function newInstance(options: ClassTransformOptions, cls: AnyClass, source: AnyObject): AnyObject {
  if (isMapClass(cls)) return newCollection(options, cls, source) as unknown as AnyObject;
  const { createInstance } = options;
  if (createInstance === undefined) return new (cls as new () => AnyObject)();
  const instance: unknown = createInstance(cls as ClassConstructor<object>, source);
  if (isObject(instance)) return instance;
  throw new TypeError(`createInstance returned ${described(instance)} for ${cls.name}: it must return an object.`);
}

/**
 * A new instance for the copy of a value whose class has no decorators, or undefined when a copy would break the value:
 * when it has no own properties to copy, since its state is out of reach, or when its class makes no instance without
 * arguments. The `createInstance` option, when given, makes the instance whatever the value holds, and its errors are
 * thrown.
 *
 * @param options - The options of the transformation.
 * @param cls - The class of the value, if any.
 * @param value - The value to copy.
 */
export function newCopy(
  options: ClassTransformOptions,
  cls: AnyClass | undefined,
  value: AnyObject,
): AnyObject | undefined {
  const isAsked = options.createInstance !== undefined;
  if (cls === undefined || (!isAsked && ownKeysOf(value).length === 0)) return undefined;
  try {
    return newInstance(options, cls, value);
  } catch (error) {
    if (isAsked) throw error;
    return undefined;
  }
}

/**
 * The class that a place names for an object that is no collection, date, URL or other built-in value. The classes that
 * convert other values, such as `String` and `Date`, name none, and neither do those that only a collection fills.
 * `Map` and its subclasses name one for `plainToInstance`, which makes entries of the properties of a plain object.
 *
 * @param type - The class that the place gives, if any.
 * @param toClass - Whether the transformation makes instances of plain objects: `plainToInstance`.
 */
export function namedClassOf(type: ValueType['type'], toClass: boolean): AnyClass | undefined {
  if (type === undefined || isConversionTarget(type) || isCollectionClass(type)) return undefined;
  return !toClass && isMapClass(type) ? undefined : type;
}

/**
 * The class of an object that is no collection. Only an array or a `Set` fills a collection: an object that inherits
 * from `Array` without being one, such as `{ '100000000': 'x', __proto__: [] }`, has no class, and becomes a plain
 * object, which cannot turn into a huge sparse array (prevent-array-bomb.spec.ts).
 */
export function ownClassOf(value: object): AnyClass | undefined {
  const cls = classOf(value);
  return cls !== undefined && value instanceof Array ? undefined : cls;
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
 * The class of the copy that `instanceToInstance` makes of a collection: its own, or `Array`, `Set` or `Map` for one
 * that no subclass of them made, such as an array of another realm.
 */
export function copyClassOf(value: AnyCollection): AnyClass {
  const base = Array.isArray(value) ? Array : value instanceof Set ? Set : Map;
  const cls = classOf(value);
  return cls !== undefined && cls.prototype instanceof base ? cls : base;
}

/**
 * Tells the class of the copy of an instance of a subclass of `Array`, `Set` or `Map`, as `copyClassOf` gives it: the
 * copy then gets the other own properties of the instance.
 */
export function isCollectionSubclass(cls: AnyClass | undefined): cls is AnyClass {
  return cls !== undefined && cls !== Array && cls !== Set && cls !== Map;
}

/**
 * A new, empty collection of `Array`, `Set`, `Map` or a subclass of them, for the transformation to fill. For a
 * subclass, the one that the `createInstance` option builds from the source, which must be a new, empty collection of
 * the same kind, or a `TypeError` names the class; or else `new cls()`, emptied of what its constructor added.
 *
 * @param options - The options of the transformation.
 * @param cls - The class.
 * @param source - The collection that `instanceToInstance` copies, or the value whose elements or entries
 * `plainToInstance` transforms into the new collection.
 */
export function newCollection(options: ClassTransformOptions, cls: AnyClass, source: object): Collection {
  const { createInstance } = options;
  if (createInstance === undefined || cls === Array || cls === Set || cls === Map) {
    const collection = new (cls as new () => Collection)();
    if (sizeOf(collection) > 0) {
      if (Array.isArray(collection)) collection.length = 0;
      else collection.clear();
    }
    return collection;
  }
  const prototype: unknown = cls.prototype;
  const base = prototype instanceof Array ? Array : prototype instanceof Set ? Set : Map;
  const instance: unknown = createInstance(cls as ClassConstructor<object>, source);
  const isCollection = isKindOf(base, instance);
  if (isCollection && instance !== source && sizeOf(instance) === 0) return instance;
  const returned = !isCollection
    ? described(instance)
    : instance === source
      ? 'the collection being transformed'
      : 'a collection that is not empty';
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
 * Tells whether a member of a new instance must be left as it is, when transforming to a class: a method, an accessor
 * without a setter, or a field that holds a function. No getter runs: one may need what its setter has yet to store.
 */
function isProtectedMember(newValue: AnyObject, key: string): boolean {
  const prototype: unknown = Object.getPrototypeOf(newValue);
  // Most properties are fields, which the prototype chain does not have: only its members need their descriptor.
  if (isObject(prototype) && key in prototype && !getPropertyDescriptor(prototype, key).set) return true;
  return Object.getOwnPropertyDescriptor(newValue, key)?.value instanceof Function;
}

/**
 * Tells whether the new object of a walk takes a key. The entries of a `Map` take any, such as "size" or "get"; an
 * object takes any but `__proto__`, which would set its prototype, and an instance of a class keeps its protected
 * members too.
 *
 * @param walk - The object being transformed.
 * @param key - The key.
 * @param toPlain - Whether the new object is a plain object, whatever the class of the value.
 */
export function takesKey({ newValue, view, entries }: Walk, key: string, toPlain: boolean): boolean {
  if (entries) return true;
  if (key === '__proto__') return false;
  return toPlain || view === undefined || !isProtectedMember(newValue as AnyObject, key);
}
