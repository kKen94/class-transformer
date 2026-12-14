import type { ClassTransformOptions, MethodOrGetterDecorator } from '../interfaces/index.js';
import { instanceToPlain } from '../transform-functions.js';
import { decorateResult } from './decorator-helpers.js';

/**
 * Transforms what a method or a getter returns from class instances to plain objects. If it returns a promise, its
 * result is transformed.
 *
 * Can be applied to methods and getters.
 */
export function TransformInstanceToPlain(options?: ClassTransformOptions): MethodOrGetterDecorator {
  return decorateResult('TransformInstanceToPlain', result => instanceToPlain(result, options));
}
