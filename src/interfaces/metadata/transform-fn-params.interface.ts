import type { TransformationType } from '../../constants/transformation-type.constant.js';
import type { PlatformAbortSignal } from '../abort-signal-like.interface.js';
import type { ClassTransformOptions } from '../class-transformer-options.interface.js';

/**
 * What the function given to the `@Transform` decorator receives, and the condition given to `@Exclude`.
 *
 * The types that you give for `V`, `O` and `C` are what you state of the values: nothing checks them at run time.
 * Transforming to a class, the value and the object that holds it are input, which may be of any type: check them
 * before you use them as one.
 *
 * @typeParam V - The type of the value.
 * @typeParam O - The type of the object that holds the property.
 * @typeParam C - The type of the `context` option.
 */
export interface TransformFnParams<V = unknown, O = Record<string, unknown>, C = unknown> {
  /**
   * The value of the property. Plain-to-class and class-to-class transformations call the function after converting the
   * value to the class given by `@Type`; class-to-plain transformations call it before converting the value to a plain
   * one. With several `@Transform` decorators, each one receives what the one above it returned. In the async
   * transformations, a property that holds a promise gives the value it resolves to, and so does a function before that
   * returns one; the sync transformations give the promise. Transforming to a class, an exposed property that the plain
   * object lacks, or holds as `undefined`, gives its default: the value that the new instance has. The condition of
   * `@Exclude` receives the value that the source object holds, before the `@Transform` functions and the conversion.
   */
  value: V;

  /**
   * The name of the property in the class.
   */
  key: string;

  /**
   * The source object that holds the property: the plain object or the instance being transformed.
   */
  obj: O;

  /**
   * The direction of the transformation.
   */
  type: TransformationType;

  /**
   * The options of the transformation.
   */
  options: ClassTransformOptions<C>;

  /**
   * The `context` option of the transformation, as it was given: undefined without the option.
   */
  context: C;

  /**
   * The `signal` option of the async transformations, so that a function that returns a promise can stop its work when
   * the transformation aborts. Undefined in the sync transformations, and without the option.
   */
  signal?: PlatformAbortSignal;
}
