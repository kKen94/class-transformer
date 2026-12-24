import type { ClassTransformOptions } from '../interfaces/index.js';
import type { PlainPath } from '../metadata/class-view.js';
import type { DroppedKeys, KeysTo } from '../metadata/validation-data.js';
import { type AnyObject, isPlainObject, isPromise, ownKeysOf, readProperty } from '../utils/index.js';
import type { Walk } from './object-writes.js';

/** Keys of a plain object, each with those that are read of the object that it holds: all of them when undefined. */
type ReadKeys = Map<string, ReadKeys | undefined>;

/** Adds the keys that lead to a value that is read, the outermost first: another path may go on where this one ends. */
function addRead(read: ReadKeys, [key, ...inner]: readonly string[]): void {
  if (key === undefined) return;
  const inside = read.has(key) ? read.get(key) : new Map<string, ReadKeys | undefined>();
  read.set(key, inner.length === 0 ? undefined : inside);
  if (inside !== undefined) addRead(inside, inner);
}

/**
 * Adds the keys of an object that no property reads, each after those that lead to the object.
 *
 * @param names - The keys of the object to look at.
 */
function addDropped(
  dropped: KeysTo[],
  object: AnyObject,
  names: readonly string[],
  read: ReadKeys,
  parents: readonly string[],
): void {
  for (const name of names) {
    const inside = read.get(name);
    if (inside === undefined && read.has(name)) continue;
    const value = readProperty(object, name);
    const keys: KeysTo = [...(parents as []), name];
    // An undefined value is none that somebody sent. On the way of a path, null stands for an object without the values
    // of the path, and a promise for the object that gave them.
    if (value === undefined || (inside !== undefined && (value === null || isPromise(value)))) continue;
    if (inside !== undefined && isPlainObject(value)) addDropped(dropped, value, ownKeysOf(value), inside, keys);
    else dropped.push(keys);
  }
}

/**
 * Records the keys of a plain object that the instance made of it did not take: class-validator, which sees the
 * instance only, then refuses them as it refuses those that the instance took and its class does not know.
 *
 * @param record - Where class-validator reads them.
 * @param walk - The plain object, and the instance made of it.
 * @param keys - The properties of the instance, each with its place in the plain object.
 * @param options - The options of the transformation.
 */
export function recordDroppedKeys(
  record: DroppedKeys,
  { value, newValue, view, omittedKey, refused }: Walk,
  keys: ReadonlyMap<string, PlainPath>,
  options: ClassTransformOptions,
): void {
  // Any other object is data of the program, such as an instance of another class: nobody sent it.
  if (!isPlainObject(value)) return;
  // What instanceToPlain wrote holds the values of the exposed getters, which no instance takes back.
  const isWritten = (property: string): boolean =>
    options.direction === 'output' && view?.exposed.has(property) === true;
  const isTaken = (property: string): boolean => !refused?.has(property) || isWritten(property);
  // Most keys are the names of their properties.
  const others = ownKeysOf(value).filter(key => key !== omittedKey && !(keys.get(key) === key && isTaken(key)));
  const dropped: KeysTo[] = [];
  if (others.length > 0) {
    const read: ReadKeys = new Map();
    for (const [property, place] of keys)
      if (isTaken(property)) addRead(read, typeof place === 'string' ? [place] : place);
    addDropped(dropped, value, others, read, []);
  }
  // The createInstance option may return an instance that another plain object filled before.
  if (dropped.length > 0) record.set(newValue, dropped);
  else record.delete(newValue);
}
