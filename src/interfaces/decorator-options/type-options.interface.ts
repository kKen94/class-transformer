import type { DiscriminatorDescriptor } from './type-discriminator-descriptor.interface.js';

/**
 * The options of the `@Type` decorator.
 */
export interface TypeOptions {
  /**
   * Chooses the class of the value from one of its properties. No transformation then calls the type function, which
   * only gives the decorator its first argument. For a hierarchy of classes, `@Discriminator` on the class that the
   * others extend says the same once, for every property that holds one of them; this option comes before it.
   */
  discriminator?: DiscriminatorDescriptor;

  /**
   * Whether the instances keep the discriminator property. It holds for the discriminator above, and for the one of
   * the class that the type function names, whose own option of this name it comes before.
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
