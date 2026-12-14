import type { ClassConstructor } from '../class-constructor.type.js';

/**
 * Chooses the class of a value from one of its properties, for properties that can hold instances of several classes.
 */
export interface DiscriminatorDescriptor {
  /**
   * The name of the property of the value that holds the name of its type.
   */
  property: string;

  /**
   * The possible types. The transformer creates an instance of the class whose name matches the discriminator
   * property of the value.
   */
  subTypes: {
    /**
     * The name of the type, as the discriminator property holds it.
     */
    name: string | number;

    /**
     * The class of the type.
     */
    value: ClassConstructor<unknown>;
  }[];
}
