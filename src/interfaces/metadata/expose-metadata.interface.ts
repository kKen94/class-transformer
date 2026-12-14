import type { AnyClass } from '../class-constructor.type.js';
import type { ExposeOptions } from '../decorator-options/expose-options.interface.js';

/**
 * The metadata that the `@Expose` decorator stores for a class or a property.
 */
export interface ExposeMetadata {
  /**
   * The decorated class, or the class that declares the decorated property.
   */
  target: AnyClass;

  /**
   * The name of the decorated property; undefined when the decorator is applied to the class.
   */
  propertyName: string | undefined;

  /**
   * The options given to the decorator.
   */
  options: ExposeOptions;
}
