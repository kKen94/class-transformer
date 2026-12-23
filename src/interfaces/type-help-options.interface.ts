import type { AnyClass } from './class-constructor.type.js';

/**
 * What a type function receives, to choose the class of a value from the data being transformed.
 */
export interface TypeHelpOptions {
  /**
   * The value to transform: that of the property, or one element of its collection, an array, a `Set`, a `Map` or a
   * record. A function that reads it, by this name, is asked for each element; one that does not is asked once for the
   * whole property. For a collection without elements it is undefined, and what the function then returns or throws
   * after reading it is dropped. Transforming to a plain object, it is what the `@Transform` functions made of the
   * value.
   *
   * It is an accessor of these options: a copy made by spreading them does not hold it. Transforming to a class it is
   * input, which may be of any type: check it before you read a property of it.
   */
  value: unknown;

  /**
   * The object being built, the one that will hold the property.
   */
  newObject: unknown;

  /**
   * The source object that holds the property.
   */
  object: Record<string, unknown>;

  /**
   * The name of the property being transformed.
   */
  property: string;
}

/**
 * Returns the class to transform a value into: the function given to the `@Type` decorator.
 */
export type TypeFunction = (options: TypeHelpOptions) => AnyClass;
