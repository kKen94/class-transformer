import type { DiscriminatorDescriptor } from './type-discriminator-descriptor.interface.js';

/**
 * The options of the `@Type` decorator.
 */
export interface TypeOptions {
  /**
   * Chooses the class of the value from one of its properties.
   */
  discriminator?: DiscriminatorDescriptor;

  /**
   * Keeps the discriminator property on the transformed value.
   *
   * @default false
   */
  keepDiscriminatorProperty?: boolean;

  /**
   * The collection that holds the values of the property: `Map`, `Set`, or a subclass of `Array`.
   *
   * The transformer reads it from the type that TypeScript emits with `emitDecoratorMetadata`, through
   * reflect-metadata. Give it here with standard decorators, which come without that type, or without
   * reflect-metadata.
   *
   * @example
   * ```ts
   * @Type(() => Weapon, { collection: Map })
   * weapons: Map<string, Weapon>;
   * ```
   */
  collection?: MapConstructor | (new () => Set<unknown> | unknown[]);
}
