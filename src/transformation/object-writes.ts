import type { AnyClass } from '../interfaces/index.js';
import type { ClassMetadata } from '../metadata/class-metadata.js';
import { type AnyObject, defineValue, isPlainObject, toPropertyKey } from '../utils/index.js';
import type { PathWriter } from './path-writer.js';
import { Pending, quiet } from './pending.js';

/**
 * The object, record or `Map` being transformed, the class of an object and the metadata of that class, and the new
 * object being built.
 */
export interface Walk {
  readonly value: AnyObject;
  readonly newValue: AnyObject | Map<unknown, unknown>;
  readonly cls: AnyClass | undefined;
  readonly metadata: ClassMetadata | undefined;
  /** The writes of the values that an async transformation waits for. */
  writes: Promise<unknown>[] | undefined;
}

/**
 * The new value of a property or an element that the transformation leaves out: a circular reference, which the
 * circular check leaves out, also once a promise resolves to it in an async transformation.
 */
export const SKIPPED: unique symbol = Symbol('skipped');

/** Sets a property of a new object, or an entry of a new `Map`. */
export function put(newValue: AnyObject | Map<unknown, unknown>, key: unknown, value: unknown): void {
  if (newValue instanceof Map) newValue.set(key, value);
  else newValue[toPropertyKey(key)] = value;
}

/** Removes a property of a new object, or an entry of a new `Map`. */
function removeKey(newValue: AnyObject | Map<unknown, unknown>, key: unknown): void {
  if (newValue instanceof Map) newValue.delete(key);
  else Reflect.deleteProperty(newValue, toPropertyKey(key));
}

/**
 * Tells whether a new object lacks a key, which a value that an async transformation waits for then holds in its
 * place. A plain object takes any key as its own, even one that it inherits, such as `toString`; an instance of a
 * class keeps the members of its prototype chain, whose setters must not receive a value that is still to come.
 */
function lacks(newValue: AnyObject | Map<unknown, unknown>, key: unknown): boolean {
  if (newValue instanceof Map) return !newValue.has(key);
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
 * order.
 *
 * @param walk - The object being transformed.
 * @param newKey - The key of the value in the new object.
 * @param value - The new value.
 * @param exposeUnsetFields - The option of the same name.
 */
export function writeProperty(walk: Walk, newKey: unknown, value: unknown, exposeUnsetFields: boolean): void {
  const { newValue } = walk;
  if (value instanceof Pending) {
    const added = lacks(newValue, newKey);
    if (added) put(newValue, newKey, undefined);
    writeLater(walk, value, data => {
      if (data !== SKIPPED && (data !== undefined || exposeUnsetFields)) put(newValue, newKey, data);
      else if (added) removeKey(newValue, newKey);
    });
  } else if (value !== undefined || exposeUnsetFields) {
    put(newValue, newKey, value);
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
  path: readonly string[],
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
 * Defines a value of a new record, which keeps undefined values, as data: a value that an async transformation waits
 * for once it comes, and its key at once.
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
  } else {
    defineValue(record, key, value);
  }
}

/** The new object of a walk, or once an async transformation has written the values it waits for, its promise. */
export function finishWalk(walk: Walk): unknown {
  const { writes, newValue } = walk;
  return writes === undefined ? newValue : new Pending(Promise.all(writes).then(() => newValue));
}
