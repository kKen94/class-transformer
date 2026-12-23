import type { AnyClass } from '../interfaces/index.js';
import { isObject } from '../utils/index.js';
import { getOwnMetadata } from './decorator-entries.js';

/** Where class-validator 2.x keeps its rules: a map by class on the global object, and entries on the class. */
const VALIDATION_DATA = Symbol.for('@kken94/class-validator.metadata-storage.v2');
const VALIDATION_ENTRIES = Symbol.for('@kken94/class-validator.decorator-entries.v2');

/**
 * Tells whether a class itself, not its ancestors, has rules of class-validator, applied with either decorator
 * implementation. This library needs no class-validator: it looks under the registered symbols that every copy of it
 * shares, and takes anything else that it finds there as no rules.
 */
export function hasValidationRules(target: AnyClass): boolean {
  const data: unknown = Reflect.get(globalThis, VALIDATION_DATA);
  const validations = isObject(data) && data.version === 2 ? data.validations : undefined;
  return (
    (validations instanceof Map && validations.has(target)) || getOwnMetadata(target, VALIDATION_ENTRIES) !== undefined
  );
}
