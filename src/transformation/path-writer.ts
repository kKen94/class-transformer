import type { AnyClass } from '../interfaces/index.js';
import type { PlainPath } from '../metadata/class-view.js';
import { type AnyObject, defineValue, isObject, isPlainObject } from '../utils/index.js';
import { samePlaceError } from './plain-names.js';

/**
 * Reads the value at a path of a plain object, through own properties, and plain objects only past the first key. A
 * missing key, or an object on the way that is not a plain object, gives `undefined`, as a missing key of the object
 * itself does. A promise on the way stops the reading when the transformation waits for it.
 *
 * @param object - The object being transformed.
 * @param path - The keys of the place.
 * @param isAwaited - Tells the promises that the transformation waits for.
 * @returns The value, and the keys still to read in what it resolves to, for a promise on the way.
 */
export function readPath(
  object: AnyObject,
  path: readonly string[],
  isAwaited: (value: unknown) => value is PromiseLike<unknown>,
): { value: unknown; rest: readonly string[] } {
  let value: unknown = object;
  for (const [index, key] of path.entries()) {
    if (index > 0 && isAwaited(value)) return { value, rest: path.slice(index) };
    const holder = index === 0 || isPlainObject(value) ? value : undefined;
    if (!isObject(holder) || !Object.hasOwn(holder, key)) return { value: undefined, rest: [] };
    value = holder[key];
  }
  return { value, rest: [] };
}

/** The key of a place in the map of its owners: the JSON of its keys, which may contain dots. */
function placeOf(path: readonly string[], index: number): string {
  return JSON.stringify(path.slice(0, index + 1));
}

/**
 * Writes the properties that sit at a path into a new plain object, after its other properties, making the plain
 * objects on the way: properties whose paths start alike share these objects. A place that another property took
 * throws a `TypeError` that names both properties.
 */
export class PathWriter {
  readonly #object: AnyObject;
  readonly #cls: AnyClass;
  /** The property that took each place, by the JSON of its keys. */
  readonly #owners = new Map<string, string>();

  /**
   * @param object - The new plain object.
   * @param cls - The class of the object being transformed, which the errors name.
   * @param keys - The properties of the object, each with its place in the new object: those that have a name there
   * are already written.
   */
  constructor(object: AnyObject, cls: AnyClass, keys: ReadonlyMap<string, PlainPath>) {
    this.#object = object;
    this.#cls = cls;
    for (const [property, name] of keys) if (typeof name === 'string') this.#owners.set(placeOf([name], 0), property);
  }

  /**
   * Writes the value of a property at its path.
   *
   * @param property - The name of the property in the class.
   * @param path - The keys of its place in the new object.
   * @param value - Its transformed value.
   */
  write(property: string, path: readonly string[], value: unknown): void {
    const last = path.length - 1;
    let target = this.#object;
    for (const [index, key] of path.entries()) {
      const taken = Object.hasOwn(target, key);
      if (index === last) {
        if (taken) throw this.#conflict(property, path, index);
        this.#take(target, key, value, property, path, index);
        return;
      }
      if (!taken) this.#take(target, key, {}, property, path, index);
      const next = target[key];
      if (!isPlainObject(next)) throw this.#conflict(property, path, index);
      target = next;
    }
  }

  /** Writes a value at a free place of the new object, which the property then owns. */
  #take(
    target: AnyObject,
    key: string,
    value: unknown,
    property: string,
    path: readonly string[],
    index: number,
  ): void {
    defineValue(target, key, value);
    this.#owners.set(placeOf(path, index), property);
  }

  /** The error of a place that another property took: the one that took it, or the nearest place around it. */
  #conflict(property: string, path: readonly string[], index: number): TypeError {
    let owner: string | undefined;
    for (let place = 0; place <= index; place++) owner = this.#owners.get(placeOf(path, place)) ?? owner;
    return samePlaceError(this.#cls, String(owner), property, path.slice(0, index + 1).join('.'));
  }
}
