import type { AnyClass, ClassConstructor, ClassTransformOptions } from '../interfaces/index.js';
import { type AnyObject, isObject } from '../utils/index.js';

/**
 * Fails on a value that `plainToInstance` cannot make an instance of a class from: one that is neither an object nor
 * null nor undefined. The message tells its type, never the value.
 *
 * @param value - The value given to `plainToInstance`, or an element of the array given to it.
 * @param cls - The class to make instances of.
 */
export function checkInstanceSource(value: unknown, cls: AnyClass): void {
  if (value === undefined || typeof value === 'object') return;
  throw new TypeError(
    `plainToInstance cannot make an instance of ${cls.name || 'a class'} from a ${typeof value}: give it an object, ` +
      'an array of objects, null or undefined.',
  );
}

/** Tells `Map` and its subclasses, whose instances always come from their constructors. */
function isMapClass(cls: AnyClass): boolean {
  return cls === Map || cls.prototype instanceof Map;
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
  const result = instance == null ? String(instance) : `a ${typeof instance}`;
  throw new TypeError(`createInstance returned ${result} for ${cls.name}: it must return an object.`);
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
