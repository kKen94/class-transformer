import { defaultOptions } from '../constants/default-options.constant.js';
import type { TransformationType } from '../constants/transformation-type.constant.js';
import type { AnyClass, AsyncTransformOptions, ClassTransformOptions } from '../interfaces/index.js';
import { settled, untilAborted } from './pending.js';
import { TransformOperationExecutor } from './transform-operation-executor.js';

/**
 * Runs one transformation of a value into a class, with the given options over the default ones.
 *
 * @param transformationType - The direction of the transformation.
 * @param value - The value to transform.
 * @param cls - The class to transform the value into, if any.
 * @param options - The options of the transformation.
 * @returns The transformed value.
 */
export function runTransformation(
  transformationType: TransformationType,
  value: unknown,
  cls: AnyClass | undefined,
  options: ClassTransformOptions | undefined,
): unknown {
  return new TransformOperationExecutor(transformationType, { ...defaultOptions, ...options }, cls, false).transform(
    value,
    cls,
  );
}

/**
 * Runs one async transformation of a value into a class, with the given options over the default ones: it waits for
 * every promise it meets. A signal that has aborted rejects it before any work.
 *
 * @param transformationType - The direction of the transformation.
 * @param value - The value to transform.
 * @param cls - The class to transform the value into, if any.
 * @param options - The options of the transformation, with the signal that aborts it.
 * @returns The promise of the transformed value.
 */
export async function runTransformationAsync(
  transformationType: TransformationType,
  value: unknown,
  cls: AnyClass | undefined,
  options: AsyncTransformOptions | undefined,
): Promise<unknown> {
  const signal = options?.signal;
  if (signal?.aborted) throw signal.reason;
  const executor = new TransformOperationExecutor(transformationType, { ...defaultOptions, ...options }, cls, true);
  const stop = (): void => {
    executor.stop();
  };
  let result: unknown;
  try {
    result = executor.transform(value, cls);
  } catch (error) {
    stop();
    throw error;
  }
  // The promise of the transformed value, once every promise in it has resolved.
  return untilAborted(Promise.resolve(settled(result)), signal, stop);
}
