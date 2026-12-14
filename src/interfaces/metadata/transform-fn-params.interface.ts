import type { TransformationType } from '../../constants/transformation-type.constant.js';
import type { ClassTransformOptions } from '../class-transformer-options.interface.js';

/**
 * What the function given to the `@Transform` decorator receives.
 */
export interface TransformFnParams {
  /**
   * The value of the property. Plain-to-class and class-to-class transformations call the function after converting
   * the value to the class given by `@Type`; class-to-plain transformations call it before converting the value to a
   * plain one. With several `@Transform` decorators, each one receives what the one above it returned.
   */
  value: any;

  /**
   * The name of the property in the class.
   */
  key: string;

  /**
   * The source object that holds the property.
   */
  obj: any;

  /**
   * The direction of the transformation.
   */
  type: TransformationType;

  /**
   * The options of the transformation.
   */
  options: ClassTransformOptions;
}
