import type { AnyClass } from './class-constructor.type.js';

/**
 * Gives the classes of the properties of a class without the `@Type` decorator,
 * for example for classes you cannot decorate.
 */
export interface TargetMap {
  /**
   * The class whose properties are described.
   */
  target: AnyClass;

  /**
   * The class of each property, by property name: only the keys of the object itself name properties, never the
   * members that it inherits, such as `constructor` and `toString`.
   */
  properties: Record<string, AnyClass | BigIntConstructor>;
}
