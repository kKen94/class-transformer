import type { AnyClass } from '../class-constructor.type.js';
import type { TypeOptions } from '../decorator-options/type-options.interface.js';
import type { TypeFunction } from '../type-help-options.interface.js';

/**
 * The metadata that the `@Type` decorator stores for a property.
 */
export interface TypeMetadata {
  /**
   * The class that declares the property.
   */
  target: AnyClass;

  /**
   * The name of the property.
   */
  propertyName: string;

  /**
   * The class that holds the values of the property: the `collection` option, or else the type that TypeScript
   * emits with `emitDecoratorMetadata`, read through reflect-metadata. Undefined when neither is available.
   */
  reflectedType: AnyClass | BigIntConstructor | undefined;

  /**
   * Returns the class of the values of the property.
   */
  typeFunction: TypeFunction;

  /**
   * The options given to the decorator.
   */
  options: TypeOptions;
}
