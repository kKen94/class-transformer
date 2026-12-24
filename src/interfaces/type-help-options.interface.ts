import type { AnyClass } from './class-constructor.type.js';

/**
 * What a type function receives, to choose the class of a value from the data being transformed.
 *
 * The types that you give for `V` and `C` are what you state of the values: nothing checks them at run time.
 *
 * @typeParam V - The type of the value.
 * @typeParam C - The type of the `context` option.
 */
export interface TypeHelpOptions<V = unknown, C = unknown> {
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
  value: V;

  /**
   * The object being built, the one that will hold the property. In an async transformation it holds what comes before
   * the first promise of the source object, and gets the rest once every promise has resolved.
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

  /**
   * The `context` option of the transformation, as it was given: undefined without the option.
   */
  context: C;
}

/**
 * Returns the class to transform a value into: the function given to the `@Type` decorator. `BigInt`, which is no
 * constructor, stands for the `bigint` values.
 *
 * @typeParam V - The type of the value.
 * @typeParam C - The type of the `context` option.
 */
export type TypeFunction<V = unknown, C = unknown> = (options: TypeHelpOptions<V, C>) => AnyClass | BigIntConstructor;
