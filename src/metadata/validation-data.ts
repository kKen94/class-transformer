import type { AnyClass } from '../interfaces/index.js';
import { type AnyObject, isObject } from '../utils/index.js';
import { getOwnMetadata } from './decorator-entries.js';

/** Where class-validator 2.x keeps its rules: a map by class on the global object, and entries on the class. */
const VALIDATION_DATA = Symbol.for('@kken94/class-validator.metadata-storage.v2');
const VALIDATION_ENTRIES = Symbol.for('@kken94/class-validator.decorator-entries.v2');

/** The keys that lead to a value of a plain object, the outermost first. */
export type KeysTo = readonly [string, ...string[]];

/** The keys of plain objects that the instances made of them did not take, by instance. */
export type DroppedKeys = WeakMap<object, readonly KeysTo[]>;

/**
 * What class-validator 2.x shares under a registered symbol, when the application loads it. This library needs no
 * class-validator, and takes anything else that it finds there as none.
 */
function getValidationData(): AnyObject | undefined {
  const data: unknown = Reflect.get(globalThis, VALIDATION_DATA);
  return isObject(data) && data.version === 2 ? data : undefined;
}

/**
 * The properties with rules of class-validator on a class itself, not on its ancestors, applied with either decorator
 * implementation; undefined for a class without rules.
 */
export function getValidatedProperties(target: AnyClass): string[] | undefined {
  const validations = getValidationData()?.validations;
  const shared: unknown = validations instanceof Map ? validations.get(target) : undefined;
  const own = getOwnMetadata(target, VALIDATION_ENTRIES);
  if (shared === undefined && own === undefined) return undefined;
  return [shared, own]
    .flat()
    .map(rule => (isObject(rule) ? rule.propertyName : undefined))
    .filter(name => typeof name === 'string');
}

/**
 * Where class-validator reads the keys that `plainToInstance` dropped, to report them with its `forbidNonWhitelisted`
 * option; undefined when the application does not load it, since nobody would read them.
 */
export function getDroppedKeys(): DroppedKeys | undefined {
  const dropped = getValidationData()?.droppedKeys;
  return dropped instanceof WeakMap ? (dropped as DroppedKeys) : undefined;
}
