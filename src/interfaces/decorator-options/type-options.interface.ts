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
   * The collection that holds the values of the property: `Map`, `Set`, a subclass of `Array`, or `Object` for a
   * record, a plain object whose values all have the class of the type function.
   *
   * The transformer reads `Map`, `Set` and subclasses of `Array` from the type that TypeScript emits with
   * `emitDecoratorMetadata`, through reflect-metadata. Give them here with standard decorators, which come without that
   * type, or without reflect-metadata. A record always needs the option: TypeScript emits `Object` for interfaces and
   * unions too, so the declared type cannot tell a record.
   *
   * @example
   * ```ts
   * @Type(() => Weapon, { collection: Map })
   * weapons: Map<string, Weapon>;
   *
   * @Type(() => Photo, { collection: Object })
   * photos: Record<string, Photo>;
   * ```
   */
  collection?: MapConstructor | ObjectConstructor | (new () => Set<unknown> | unknown[]);
}
