import type { AnyClass } from '../interfaces/index.js';
import { isObject } from './object.util.js';

/**
 * The key that names a public class on its prototype. It is the same in every copy of this major version loaded in one
 * process, such as its ESM and its CommonJS build, whose classes are otherwise distinct.
 */
const CLASS_NAME = Symbol.for('@kken94/class-transformer.class-name.v2');

/**
 * Names a class on its prototype, so that the copies of the class in other copies of the library recognize its
 * instances.
 */
export function nameSharedClass(cls: AnyClass, name: string): void {
  Object.defineProperty(cls.prototype, CLASS_NAME, { value: name });
}

/**
 * The `instanceof` of a class that `nameSharedClass` named: true for its own instances and for those of the class of
 * the same name in another copy of the library, and of the classes that extend it there. A subclass that has no such
 * name, which no other copy has, gets the plain check.
 *
 * @param cls - The class on the right of `instanceof`: the named one, or a subclass of it.
 * @param named - The class that `nameSharedClass` named.
 * @param name - Its name.
 * @param value - The value on the left of `instanceof`.
 */
export function isSharedInstance(cls: AnyClass, named: AnyClass, name: string, value: unknown): boolean {
  if (Function.prototype[Symbol.hasInstance].call(cls, value)) return true;
  if (cls !== named || !isObject(value)) return false;
  for (let current: object | null = value; current; current = Object.getPrototypeOf(current) as object | null) {
    if (Reflect.get(current, CLASS_NAME) === name) return true;
  }
  return false;
}
