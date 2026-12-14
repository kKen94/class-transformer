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
   * The class of each property, by property name.
   */
  properties: Record<string, AnyClass>;
}
