import { defaultOptions } from '../constants/default-options.constant.js';
import type { TransformationType } from '../constants/transformation-type.constant.js';
import type { AnyClass, AsyncTransformOptions, ClassTransformOptions } from '../interfaces/index.js';
import { unlessSkipped } from './object-writes.js';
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
  cls: AnyClass | BigIntConstructor | undefined,
  options: ClassTransformOptions | undefined,
): unknown {
  const allOptions = { ...defaultOptions, ...options };
  return unlessSkipped(new TransformOperationExecutor(transformationType, allOptions, value, cls, false).run());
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
  cls: AnyClass | BigIntConstructor | undefined,
  options: AsyncTransformOptions | undefined,
): Promise<unknown> {
  const signal = options?.signal;
  if (signal?.aborted) throw signal.reason;
  const allOptions = { ...defaultOptions, ...options };
  const executor = new TransformOperationExecutor(transformationType, allOptions, value, cls, true);
  const stop = (): void => {
    executor.stop();
  };
  let result: unknown;
  try {
    result = executor.run();
  } catch (error) {
    stop();
    throw error;
  }
  // The promise of the transformed value, once every promise in it has resolved.
  return unlessSkipped(await untilAborted(Promise.resolve(settled(result)), signal, stop));
}
