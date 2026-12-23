import type { ClassView, PathKeys } from '../metadata/class-view.js';
import { type AnyObject, defineValue, isPlainObject, toPropertyKey } from '../utils/index.js';
import type { PathWriter } from './path-writer.js';
import { Pending, quiet, settled } from './pending.js';

/** The name of its class that the plain object of an instance holds, where a discriminator tells it from others. */
export interface SubtypeName {
  /** The property that holds the name. */
  readonly property: string;
  /**
   * The names of the class, the first of which is written when neither the instance nor its plain object holds one. A
   * fallback class has none: its instances keep the name that they hold.
   */
  readonly names: readonly (string | number)[];
}

/** What the class that applies to an object decides of its walk. */
export interface ObjectClass {
  /** What the decorators of the class say in this transformation; undefined for an object without a class. */
  readonly view: ClassView | undefined;
  /**
   * What the decorators of the class that the place names say, when the object is an instance of a subclass: what they
   * leave out stays out.
   */
  readonly bound: ClassView | undefined;
  /** The key of the plain object that names the class, when a new instance goes without it. */
  readonly omittedKey: string | undefined;
  /** The name of the class to write in the new plain object, if any. */
  readonly subtype: SubtypeName | undefined;
}

/** What an object without a class has: no decorators. */
export const NO_CLASS: ObjectClass = { view: undefined, bound: undefined, omittedKey: undefined, subtype: undefined };

/** The object, record or `Map` being transformed, and the new object being built. */
export interface Walk extends ObjectClass {
  readonly value: AnyObject;
  readonly newValue: AnyObject | Map<unknown, unknown>;
  /**
   * Whether the keys go to the entries of the new object, a `Map`; else to its properties, as those of the copy of an
   * instance of a subclass of `Map` do.
   */
  readonly entries: boolean;
  /**
   * What every write waits for in an async transformation: the elements or entries of the copy of an instance of a
   * subclass of `Array`, `Set` or `Map`, which come before its other own properties.
   */
  readonly after: Promise<unknown> | undefined;
  /** The writes of the values that an async transformation waits for. */
  writes: Promise<unknown>[] | undefined;
}

/**
 * The walk of the properties of an object into a new object.
 *
 * @param value - The object being transformed.
 * @param newValue - The new object.
 * @param cls - What the class that applies to the object decides.
 * @param entries - Whether the keys go to the entries of the new object, a `Map`, instead of its properties.
 * @param after - What every write waits for.
 */
export function newWalk(
  value: object,
  newValue: object,
  { view, bound, omittedKey, subtype }: ObjectClass,
  entries = false,
  after?: Promise<unknown>,
): Walk {
  const writes = after === undefined ? undefined : [after];
  const [source, target] = [value as AnyObject, newValue as AnyObject];
  return { value: source, newValue: target, view, bound, omittedKey, subtype, entries, after, writes };
}

/**
 * The new value of a property or an element that the transformation leaves out: a circular reference, which the
 * circular check leaves out, also once a promise resolves to it in an async transformation.
 */
export const SKIPPED: unique symbol = Symbol('skipped');

/** A new value for a place that nothing can be left out of, such as a promise: undefined instead of `SKIPPED`. */
export function unlessSkipped(value: unknown): unknown {
  return value === SKIPPED ? undefined : value;
}

/** Sets a property of the new object of a walk, or an entry of its new `Map`. */
export function put({ newValue, entries }: Walk, key: unknown, value: unknown): void {
  if (entries) (newValue as Map<unknown, unknown>).set(key, value);
  else (newValue as AnyObject)[toPropertyKey(key)] = value;
}

/** Removes a property of the new object of a walk, or an entry of its new `Map`. */
function removeKey({ newValue, entries }: Walk, key: unknown): void {
  if (entries) (newValue as Map<unknown, unknown>).delete(key);
  else Reflect.deleteProperty(newValue, toPropertyKey(key));
}

/**
 * Tells whether the new object of a walk lacks a key, which a value that an async transformation waits for then holds
 * in its place. A plain object takes any key as its own, even one that it inherits, such as `toString`; an instance of
 * a class keeps the members of its prototype chain, whose setters must not receive a value that is still to come.
 */
function lacks({ newValue, entries }: Walk, key: unknown): boolean {
  if (entries) return !(newValue as Map<unknown, unknown>).has(key);
  const propertyKey = toPropertyKey(key);
  return isPlainObject(newValue) ? !Object.hasOwn(newValue, propertyKey) : !(propertyKey in newValue);
}

/** Writes a value that an async transformation waits for once it comes; the new object waits for the write. */
function writeLater(walk: Walk, value: Pending, write: (data: unknown) => void): void {
  (walk.writes ??= []).push(quiet(value.promise.then(write)));
}

/**
 * Writes the new value of a property, or of a `Map` entry: an undefined value only with `exposeUnsetFields`. A value
 * that an async transformation waits for is written once it comes, and its key at once, so that the keys keep their
 * order, and so is any value of a walk whose writes wait.
 *
 * @param walk - The object being transformed.
 * @param newKey - The key of the value in the new object.
 * @param value - The new value.
 * @param exposeUnsetFields - The option of the same name.
 */
export function writeProperty(walk: Walk, newKey: unknown, value: unknown, exposeUnsetFields: boolean): void {
  const { after } = walk;
  const written =
    after === undefined ? value : new Pending(Promise.all([settled(value), after]).then(([data]) => data));
  if (written instanceof Pending) {
    const added = lacks(walk, newKey);
    if (added) put(walk, newKey, undefined);
    writeLater(walk, written, data => {
      if (data !== SKIPPED && (data !== undefined || exposeUnsetFields)) put(walk, newKey, data);
      else if (added) removeKey(walk, newKey);
    });
  } else if (written !== undefined || exposeUnsetFields) {
    put(walk, newKey, written);
  }
}

/**
 * Writes the new value of a property at its path: an undefined value only with `exposeUnsetFields`, and a value that
 * an async transformation waits for once it comes.
 *
 * @param walk - The object being transformed.
 * @param writer - The writer of the paths of the new object.
 * @param property - The name of the property in the class.
 * @param path - The keys of its place in the new object.
 * @param value - The new value.
 * @param exposeUnsetFields - The option of the same name.
 */
export function writeAtPath(
  walk: Walk,
  writer: PathWriter,
  property: string,
  path: PathKeys,
  value: unknown,
  exposeUnsetFields: boolean,
): void {
  if (value instanceof Pending) {
    writeLater(walk, value, data => {
      writeAtPath(walk, writer, property, path, data, exposeUnsetFields);
    });
  } else if (value !== SKIPPED && (value !== undefined || exposeUnsetFields)) {
    writer.write(property, path, value);
  }
}

/**
 * Defines a value of a new record, which keeps undefined values, as data, unless the transformation leaves it out: a
 * value that an async transformation waits for once it comes, and its key at once.
 *
 * @param walk - The record being transformed.
 * @param record - The new record.
 * @param key - The key of the value.
 * @param value - The new value.
 */
export function defineRecordValue(walk: Walk, record: AnyObject, key: string, value: unknown): void {
  if (value instanceof Pending) {
    defineValue(record, key, undefined);
    writeLater(walk, value, data => {
      if (data === SKIPPED) Reflect.deleteProperty(record, key);
      else defineValue(record, key, data);
    });
  } else if (value !== SKIPPED) {
    defineValue(record, key, value);
  }
}

/**
 * Writes the name of the class of an instance in its plain object, for `plainToInstance` to find the class again: the
 * one that is there already, the one that the instance holds, or else the first one of the class. A value there that is
 * no name of the class is replaced.
 */
function writeSubtype({ value, newValue }: Walk, { property, names }: SubtypeName): void {
  const plain = newValue as AnyObject;
  const isName = (name: unknown): boolean => (names as readonly unknown[]).includes(name);
  if (isName(plain[property])) return;
  const held = value[property];
  const isHeld = names.length > 0 ? isName(held) : typeof held === 'string' || typeof held === 'number';
  const name = isHeld ? held : names[0];
  if (name !== undefined) plain[property] = name;
}

/**
 * Ends a walk: once every value is written, writes the name of the class.
 *
 * @returns The new object of the walk, or, when an async transformation waits for some values, a `Pending` of it.
 */
export function finishWalk(walk: Walk): unknown {
  const { writes, newValue, subtype } = walk;
  if (writes === undefined) {
    if (subtype !== undefined) writeSubtype(walk, subtype);
    return newValue;
  }
  return new Pending(
    Promise.all(writes).then(() => {
      if (subtype !== undefined) writeSubtype(walk, subtype);
      return newValue;
    }),
  );
}
