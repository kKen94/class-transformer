import type { AnyClass, ClassConstructor } from './class-constructor.type.js';

/**
 * How a value names its class, once the functions of the discriminator have been called: what `plainToInstance` accepts
 * at a property, or for a class.
 */
export interface ResolvedDiscriminator {
  /**
   * The property of the plain object that names the class.
   */
  readonly property: string;

  /**
   * The classes with their names, in the order of their declaration. For a class with a discriminator of its own, only
   * the class itself and those that extend it. When it is empty and there is no fallback, the class is, or extends, one
   * with `@Discriminator()` that does not list it, and its transformations throw a `TypeError`.
   */
  readonly subTypes: readonly {
    /** The name of the class, as the property holds it. */
    readonly name: string | number;
    /** The class. */
    readonly value: ClassConstructor<unknown>;
  }[];

  /**
   * The class of a value whose name is missing or unknown; undefined when such a value is refused.
   */
  readonly fallback: AnyClass | undefined;

  /**
   * Whether the instances keep the property.
   */
  readonly keepDiscriminatorProperty: boolean;
}
