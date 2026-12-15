import type { ClassConstructor, ClassTransformOptions, MethodOrGetterDecorator } from '../interfaces/index.js';
import { plainToInstance } from '../transformation/transform-functions.js';
import { decorateResult } from '../utils/decorator.util.js';

/**
 * Transforms what a method or a getter returns from plain objects to instances of the given class. If it returns a
 * promise, its result is transformed.
 *
 * Can be applied to methods and getters.
 */
export function TransformPlainToInstance(
  cls: ClassConstructor<unknown>,
  options?: ClassTransformOptions
): MethodOrGetterDecorator {
  return decorateResult('TransformPlainToInstance', result => plainToInstance(cls, result, options));
}
