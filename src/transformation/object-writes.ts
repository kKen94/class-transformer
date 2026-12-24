import type { ClassTransformOptions } from '../interfaces/index.js';
import type { ClassView, PathKeys } from '../metadata/class-view.js';
import { type AnyObject, isObject, ownKeysOf, toPropertyKey } from '../utils/index.js';
import type { PathWriter } from './path-writer.js';
import { Pending, settled } from './pending.js';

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

/** The values that a new object goes without, whatever their key. */
export interface WriteRules {
  /** Whether it goes without functions, as a plain object does. */
  readonly skipsFunctions: boolean;
  /** Whether it goes without `null`: with `exposeNullFields: false`. */
  readonly skipsNull: boolean;
  /** Whether it goes without `undefined`: with `exposeUnsetFields: false`. */
  readonly skipsUndefined: boolean;
}

/** The values that the new objects of a transformation go without. */
export function writeRulesOf(toPlain: boolean, options: ClassTransformOptions): WriteRules {
  return {
    skipsFunctions: toPlain,
    skipsNull: options.exposeNullFields === false,
    skipsUndefined: options.exposeUnsetFields === false,
  };
}

/** A write into a new object that waits for its value, or for that of a write before it. */
interface LaterWrite {
  /** The value, or in an async transformation a `Pending` of it. */
  readonly value: unknown;
  readonly write: (value: unknown) => void;
}

/** The object, record or `Map` being transformed, and the new object being built. */
export interface Walk extends ObjectClass {
  readonly value: AnyObject;
  readonly newValue: AnyObject | Map<unknown, unknown>;
  readonly rules: WriteRules;
  /**
   * Whether the keys go to the entries of the new object, a `Map`; else to its properties, as those of the copy of an
   * instance of a subclass of `Map` do.
   */
  readonly entries: boolean;
  /** The values of the properties that come from the `toJSON` of the object, instead of the object itself. */
  sent: ReadonlyMap<string, unknown> | undefined;
  /**
   * In an async transformation, the writes from the first value that it waits for on. They come once it has them all, in
   * their order, so that the new object is the one that a sync transformation makes of the same values.
   */
  later: LaterWrite[] | undefined;
  /** The properties that `refuse` left out of the new object. */
  refused: Set<string> | undefined;
}

/**
 * The walk of the properties of an object into a new object.
 *
 * @param value - The object being transformed.
 * @param newValue - The new object.
 * @param cls - What the class that applies to the object decides.
 * @param rules - The values that the new object goes without.
 * @param entries - Whether the keys go to the entries of the new object, a `Map`, instead of its properties.
 */
export function newWalk(
  value: object,
  newValue: object,
  { view, bound, omittedKey, subtype }: ObjectClass,
  rules: WriteRules,
  entries = false,
): Walk {
  const [source, target] = [value as AnyObject, newValue as AnyObject];
  return {
    value: source,
    newValue: target,
    view,
    bound,
    omittedKey,
    subtype,
    rules,
    entries,
    sent: undefined,
    later: undefined,
    refused: undefined,
  };
}

/**
 * The new value of a property or an element that the transformation leaves out: a property for which a condition of
 * `@Exclude` is true, or a circular reference, which the circular check leaves out. In an async transformation a
 * promise may resolve to it.
 */
export const SKIPPED: unique symbol = Symbol('skipped');

/**
 * Leaves out of a new object a property for which there is a value: one that the object keeps as it is, such as a
 * method, or one that a condition of `@Exclude` leaves out.
 */
export function refuse(walk: Walk, property: string): typeof SKIPPED {
  (walk.refused ??= new Set()).add(property);
  return SKIPPED;
}

/** A new value for a place that nothing can be left out of, such as a promise: undefined instead of `SKIPPED`. */
export function unlessSkipped(value: unknown): unknown {
  return value === SKIPPED ? undefined : value;
}

/** Tells a value that a new object goes without. */
function isLeftOut(value: unknown, { skipsFunctions, skipsNull, skipsUndefined }: WriteRules): boolean {
  if (value === undefined) return skipsUndefined;
  if (value === null) return skipsNull;
  return value === SKIPPED || (skipsFunctions && typeof value === 'function');
}

/** Sets a property of the new object of a walk, or an entry of its new `Map`. */
function put({ newValue, entries }: Walk, key: unknown, value: unknown): void {
  if (entries) (newValue as Map<unknown, unknown>).set(key, value);
  else (newValue as AnyObject)[toPropertyKey(key)] = value;
}

/**
 * Makes a write once the values of the writes before it, and its own, have come; unless the new object goes without the
 * value.
 *
 * @param walk - The object being transformed.
 * @param value - The new value, or a `Pending` of it.
 * @param write - The write.
 */
export function writeLater(walk: Walk, value: unknown, write: (value: unknown) => void): void {
  (walk.later ??= []).push({ value, write });
}

/** Tells whether a write waits: for its value, or for that of a write before it. */
function isLater(walk: Walk, value: unknown): boolean {
  return walk.later !== undefined || value instanceof Pending;
}

/**
 * Writes the new value of a property, or of an entry of a `Map` or a record, unless the new object goes without it.
 *
 * @param walk - The object being transformed.
 * @param newKey - The key of the value in the new object.
 * @param value - The new value.
 */
export function writeProperty(walk: Walk, newKey: unknown, value: unknown): void {
  if (isLater(walk, value)) {
    writeLater(walk, value, data => {
      put(walk, newKey, data);
    });
  } else if (!isLeftOut(value, walk.rules)) put(walk, newKey, value);
}

/**
 * Writes the new value of a property at its path, unless the new object goes without it.
 *
 * @param walk - The object being transformed.
 * @param writer - The writer of the paths of the new object.
 * @param property - The name of the property in the class.
 * @param path - The keys of its place in the new object.
 * @param value - The new value.
 */
export function writeAtPath(walk: Walk, writer: PathWriter, property: string, path: PathKeys, value: unknown): void {
  if (isLater(walk, value)) {
    writeLater(walk, value, data => {
      writer.write(property, path, data);
    });
  } else if (!isLeftOut(value, walk.rules)) writer.write(property, path, value);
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
 * Tells whether an own property of an object holds `undefined`. An accessor that a library defines on the instance, as
 * those that keep a state do for the fields that they observe, holds nothing, whatever it returns.
 */
function holdsUndefined(object: AnyObject, key: string): boolean {
  return object[key] === undefined && Object.getOwnPropertyDescriptor(object, key)?.writable !== undefined;
}

/**
 * Removes the own properties of a new instance that hold `undefined`, such as the class fields without a value, which
 * every instance has. The elements of an array are none of them, and a property that cannot be deleted stays.
 */
function withoutUnsetFields(instance: unknown): unknown {
  if (!isObject(instance)) return instance;
  for (const key of ownKeysOf(instance)) if (holdsUndefined(instance, key)) Reflect.deleteProperty(instance, key);
  return instance;
}

/**
 * An instance that a transformation made, once it has all its values: with `exposeUnsetFields: false`, without the
 * class fields that nothing has set.
 *
 * @param made - The instance, or in an async transformation a `Pending` of it.
 * @param rules - The values that the new objects go without.
 */
export function completed(made: unknown, { skipsUndefined }: WriteRules): unknown {
  if (!skipsUndefined) return made;
  return made instanceof Pending ? new Pending(made.promise.then(withoutUnsetFields)) : withoutUnsetFields(made);
}

/** Completes the new object of a walk once every value is written: with the name of its class, for a plain one. */
function complete(walk: Walk, onWritten: (() => void) | undefined): unknown {
  if (walk.subtype !== undefined) writeSubtype(walk, walk.subtype);
  onWritten?.();
  return walk.newValue;
}

/**
 * Ends a walk: makes the writes that wait, once their values have come, and completes the new object.
 *
 * @param walk - The object being transformed.
 * @param onWritten - Called once every value is written.
 * @returns The new object of the walk, or, when an async transformation waits for some values, a `Pending` of it.
 */
export function finishWalk(walk: Walk, onWritten?: () => void): unknown {
  const { later, rules } = walk;
  if (later === undefined) return complete(walk, onWritten);
  return new Pending(
    Promise.all(later.map(({ value }) => settled(value))).then(values => {
      for (const [index, { write }] of later.entries()) if (!isLeftOut(values[index], rules)) write(values[index]);
      return complete(walk, onWritten);
    }),
  );
}
