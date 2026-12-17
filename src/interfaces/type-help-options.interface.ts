import type { AnyClass } from './class-constructor.type.js';

/**
 * What a type function receives, to choose the class of a value from the data being transformed.
 */
export interface TypeHelpOptions {
  /**
   * The object being built: the new instance that will hold the value, or, for the elements of an array, a `Set` or a
   * record whose `@Type` has a discriminator, the new collection.
   */
  newObject: unknown;

  /**
   * The source object that holds the value, or, for the elements of a collection whose `@Type` has a discriminator,
   * the element itself: the type function is then asked for the elements that are objects only.
   */
  object: Record<string, unknown>;

  /**
   * The name of the property being transformed; undefined for the elements of a collection whose `@Type` has a
   * discriminator.
   */
  property: string | undefined;
}

/**
 * Returns the class to transform a value into: the function given to the `@Type` decorator.
 */
export type TypeFunction = (options: TypeHelpOptions) => AnyClass;
