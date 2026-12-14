import type { AnyClass } from './class-constructor.type.js';

/**
 * What a type function receives, to choose the class of a value from the data being transformed.
 */
export interface TypeHelpOptions {
  /**
   * The object being built: the new instance that will hold the value, or the new array for the elements of an
   * array with a discriminator.
   */
  newObject: any;

  /**
   * The source object that holds the value, or the element itself for the elements of an array with a discriminator.
   */
  object: Record<string, any>;

  /**
   * The name of the property being transformed; undefined for the elements of an array with a discriminator.
   */
  property: string | undefined;
}

/**
 * Returns the class to transform a value into: the function given to the `@Type` decorator.
 */
export type TypeFunction = (options: TypeHelpOptions) => AnyClass;
