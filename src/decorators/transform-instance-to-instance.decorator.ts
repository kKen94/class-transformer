import type { ClassTransformOptions, MethodOrGetterDecorator } from '../interfaces/index.js';
import { instanceToInstance } from '../transformation/transform-functions.js';
import { decorateResult } from '../utils/decorator.util.js';

/**
 * Transforms what a method or a getter returns to new instances of their classes. If it returns a promise, its
 * result is transformed.
 *
 * Can be applied to methods and getters.
 */
export function TransformInstanceToInstance(options?: ClassTransformOptions): MethodOrGetterDecorator {
  return decorateResult('TransformInstanceToInstance', result => instanceToInstance(result, options));
}
