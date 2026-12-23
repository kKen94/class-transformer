import type { AnyClass } from '../interfaces/index.js';
import { isObject } from '../utils/index.js';
import { getOwnMetadata } from './decorator-entries.js';

/** Where class-validator 2.x keeps its rules: a map by class on the global object, and entries on the class. */
const VALIDATION_DATA = Symbol.for('@kken94/class-validator.metadata-storage.v2');
const VALIDATION_ENTRIES = Symbol.for('@kken94/class-validator.decorator-entries.v2');

/**
 * The properties with rules of class-validator on a class itself, not on its ancestors, applied with either decorator
 * implementation; undefined for a class without rules. This library needs no class-validator: it looks under the
 * registered symbols that every copy of it shares, and takes anything else that it finds there as no rules.
 */
export function getValidatedProperties(target: AnyClass): string[] | undefined {
  const data: unknown = Reflect.get(globalThis, VALIDATION_DATA);
  const validations = isObject(data) && data.version === 2 ? data.validations : undefined;
  const shared: unknown = validations instanceof Map ? validations.get(target) : undefined;
  const own = getOwnMetadata(target, VALIDATION_ENTRIES);
  if (shared === undefined && own === undefined) return undefined;
  return [shared, own]
    .flat()
    .map(rule => (isObject(rule) ? rule.propertyName : undefined))
    .filter(name => typeof name === 'string');
}
