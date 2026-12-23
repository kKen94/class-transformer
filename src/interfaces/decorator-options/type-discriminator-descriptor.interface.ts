import type { ClassConstructor } from '../class-constructor.type.js';

/**
 * One of the classes that a discriminator tells apart, with its name.
 */
export interface DiscriminatorSubType {
  /**
   * The name of the class, as the discriminator property holds it. A class may have several, each in an item of its
   * own.
   */
  name: string | number;

  /**
   * The class.
   */
  value: ClassConstructor<unknown>;
}

/**
 * How one of the properties of a plain object names the class of the value, among several.
 */
export interface DiscriminatorDescriptor {
  /**
   * The property of the plain object that names the class: a non-empty string other than `__proto__`. It is the key as
   * the plain object has it, whatever the names that `@Expose` and the naming policy give.
   */
  property: string;

  /**
   * The classes with their names, or a function that gives them, for classes that are defined later or in modules that
   * import each other. The function is called once, at the first use.
   */
  subTypes: readonly DiscriminatorSubType[] | (() => readonly DiscriminatorSubType[]);

  /**
   * Gives the class of a value whose name is missing or unknown. Without it, `plainToInstance` refuses such a value
   * with a {@link DiscriminatorError}.
   */
  fallback?: () => ClassConstructor<unknown>;
}
