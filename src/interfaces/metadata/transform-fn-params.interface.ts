import type { TransformationType } from '../../constants/transformation-type.constant.js';
import type { PlatformAbortSignal } from '../abort-signal-like.interface.js';
import type { ClassTransformOptions } from '../class-transformer-options.interface.js';

/**
 * What the function given to the `@Transform` decorator receives.
 */
export interface TransformFnParams {
  /**
   * The value of the property. Plain-to-class and class-to-class transformations call the function after converting
   * the value to the class given by `@Type`; class-to-plain transformations call it before converting the value to a
   * plain one. With several `@Transform` decorators, each one receives what the one above it returned. The value comes
   * from the data being transformed, which may be of any type: check it before using it as one. In the async
   * transformations, a property that holds a promise gives the value it resolves to, and so does a function before
   * that returns one; the sync transformations give the promise.
   */
  value: unknown;

  /**
   * The name of the property in the class.
   */
  key: string;

  /**
   * The source object that holds the property: the plain object or the instance being transformed.
   */
  obj: Record<string, unknown>;

  /**
   * The direction of the transformation.
   */
  type: TransformationType;

  /**
   * The options of the transformation.
   */
  options: ClassTransformOptions;

  /**
   * The `signal` option of the async transformations, so that a function that returns a promise can stop its work when
   * the transformation aborts. Undefined in the sync transformations, and without the option.
   */
  signal?: PlatformAbortSignal;
}
