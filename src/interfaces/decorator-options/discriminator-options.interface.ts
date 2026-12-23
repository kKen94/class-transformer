import type { DiscriminatorDescriptor } from './type-discriminator-descriptor.interface.js';

/**
 * The options of the discriminator of a class: how one of the properties of a value names the subtype to make.
 */
export interface DiscriminatorOptions extends DiscriminatorDescriptor {
  /**
   * Keeps the discriminator property on the new instance.
   *
   * @default false
   */
  keepDiscriminatorProperty?: boolean;
}
