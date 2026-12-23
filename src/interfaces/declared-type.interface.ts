import type { AnyClass } from './class-constructor.type.js';

/**
 * What `@Type()` says of a property before any value is there.
 */
export interface DeclaredType {
  /**
   * The class of the value, or of the items of its collection, and `BigInt` for a `bigint`. Undefined when only the
   * value can tell it: when the type function reads the value, the object that holds it, the object being built or the
   * `context` option, when it throws, and when it gives no class.
   */
  readonly type: AnyClass | BigIntConstructor | undefined;

  /**
   * The `collection` option: `Object` for a record.
   */
  readonly collection: AnyClass | undefined;
}
