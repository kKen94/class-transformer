import type { DiscriminatorDescriptor } from './type-discriminator-descriptor.interface.js';

/**
 * The options of the `@Discriminator` decorator: how one of the properties of a plain object names the subclass to
 * make.
 */
export interface DiscriminatorOptions extends DiscriminatorDescriptor {
  /**
   * Whether the instances keep the property that names their class. The option of the same name of `@Type`, on the
   * property that holds the value, comes before this one.
   *
   * @default false
   */
  keepDiscriminatorProperty?: boolean;
}
