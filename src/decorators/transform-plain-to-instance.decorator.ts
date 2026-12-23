import { TransformationType } from '../constants/transformation-type.constant.js';
import type { AnyClass, ClassTransformOptions, MethodOrGetterDecorator } from '../interfaces/index.js';
import { runTransformation } from '../transformation/run-transformation.js';
import { decorateResult } from '../utils/decorator.util.js';

/**
 * Transforms what a method or a getter returns from plain objects to instances of the given class, or of the subclass
 * that they name when the class has a `@Discriminator`. If it returns a promise, its result is transformed.
 *
 * Can be applied to methods and getters.
 */
export function TransformPlainToInstance(
  cls: AnyClass | BigIntConstructor,
  options?: ClassTransformOptions,
): MethodOrGetterDecorator {
  return decorateResult('TransformPlainToInstance', result =>
    runTransformation(TransformationType.PLAIN_TO_CLASS, result, cls, options),
  );
}
