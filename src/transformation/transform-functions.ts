import { defaultOptions } from '../constants/default-options.constant.js';
import { TransformationType } from '../constants/transformation-type.constant.js';
import type { ClassConstructor, ClassTransformOptions } from '../interfaces/index.js';
import { TransformOperationExecutor } from './transform-operation-executor.js';

function run(
  transformationType: TransformationType,
  value: unknown,
  cls: ClassConstructor<unknown> | undefined,
  options: ClassTransformOptions | undefined
): unknown {
  return new TransformOperationExecutor(transformationType, { ...defaultOptions, ...options }).transform(value, cls);
}

/**
 * Converts a class instance to a plain object. Also works with arrays.
 */
export function instanceToPlain<T>(object: T[], options?: ClassTransformOptions): Record<string, any>[];
export function instanceToPlain<T>(object: T, options?: ClassTransformOptions): Record<string, any>;
export function instanceToPlain(object: unknown, options?: ClassTransformOptions): unknown {
  return run(TransformationType.CLASS_TO_PLAIN, object, undefined, options);
}

/**
 * Converts a plain object to an instance of the given class. Also works with arrays.
 */
export function plainToInstance<T, V>(cls: ClassConstructor<T>, plain: V[], options?: ClassTransformOptions): T[];
export function plainToInstance<T, V>(cls: ClassConstructor<T>, plain: V, options?: ClassTransformOptions): T;
export function plainToInstance(
  cls: ClassConstructor<unknown>,
  plain: unknown,
  options?: ClassTransformOptions
): unknown {
  return run(TransformationType.PLAIN_TO_CLASS, plain, cls, options);
}

/**
 * Converts a class instance to a new instance of its class. Also works with arrays.
 */
export function instanceToInstance<T>(object: T[], options?: ClassTransformOptions): T[];
export function instanceToInstance<T>(object: T, options?: ClassTransformOptions): T;
export function instanceToInstance(object: unknown, options?: ClassTransformOptions): unknown {
  return run(TransformationType.CLASS_TO_CLASS, object, undefined, options);
}
