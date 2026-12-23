import type { AnyClass } from '../class-constructor.type.js';
import type { DiscriminatorOptions } from '../decorator-options/discriminator-options.interface.js';

/**
 * The metadata of the discriminator of a class.
 */
export interface DiscriminatorMetadata {
  /**
   * The class whose subtypes the discriminator tells apart.
   */
  target: AnyClass;

  /**
   * Always undefined: the discriminator belongs to the class, not to one of its properties.
   */
  propertyName: undefined;

  /**
   * The options of the discriminator.
   */
  options: DiscriminatorOptions;
}
