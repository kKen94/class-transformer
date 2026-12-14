import type { AnyClass } from '../class-constructor.type.js';
import type { TransformOptions } from '../decorator-options/transform-options.interface.js';
import type { TransformFnParams } from './transform-fn-params.interface.js';

/**
 * The metadata that the `@Transform` decorator stores for a property.
 */
export interface TransformMetadata {
  /**
   * The class that declares the property.
   */
  target: AnyClass;

  /**
   * The name of the property.
   */
  propertyName: string;

  /**
   * The function given to the decorator, which returns the new value.
   */
  transformFn: (params: TransformFnParams) => unknown;

  /**
   * The options given to the decorator.
   */
  options: TransformOptions;
}
