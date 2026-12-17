import type { TransformationType } from '../constants/transformation-type.constant.js';
import type { ClassTransformOptions, PlatformAbortSignal, TransformMetadata } from '../interfaces/index.js';
import type { ClassMetadata } from '../metadata/class-metadata.js';
import { type AnyObject, isPromise } from '../utils/index.js';
import { isInScope } from './property-keys.js';

/** What the `@Transform` functions of a property need from the transformation that calls them. */
export interface TransformCall {
  /** The direction of the transformation. */
  readonly type: TransformationType;
  /** The options of the transformation. */
  readonly options: ClassTransformOptions;
  /** The `signal` option of an async transformation. */
  readonly signal: PlatformAbortSignal | undefined;
  /**
   * Calls a function with the value of a promise once it resolves, in an async transformation, which waits for the
   * promises that the functions return; undefined in a sync one, which cannot.
   */
  readonly later: ((value: PromiseLike<unknown>, then: (data: unknown) => unknown) => unknown) | undefined;
}

/**
 * Calls the `@Transform` functions of a property from the one at `start` on, each with what the one before returned.
 * An async transformation gives each one what the one before resolved to; in a sync one, a function that returns a
 * promise of its own throws a `TypeError`.
 */
function runTransforms(
  call: TransformCall,
  transforms: readonly TransformMetadata[],
  start: number,
  value: unknown,
  key: string,
  obj: AnyObject,
): unknown {
  const { later } = call;
  for (const [index, { target, options, transformFn }] of transforms.entries()) {
    if (index < start || !isInScope(options, call.options)) continue;
    if (later !== undefined && isPromise(value)) {
      return later(value, data => runTransforms(call, transforms, index, data, key, obj));
    }
    const received = value;
    value = transformFn({ value, key, obj, type: call.type, options: call.options, signal: call.signal });
    if (later === undefined && value !== received && isPromise(value)) {
      throw new TypeError(
        `@Transform() of ${target.name}.${key} returned a promise: use plainToInstanceAsync, instanceToPlainAsync ` +
          'or instanceToInstanceAsync.',
      );
    }
  }
  return later !== undefined && isPromise(value) ? later(value, data => data) : value;
}

/**
 * The value of a property once the `@Transform` functions of this direction, in the groups and versions of the
 * transformation, have run on it: the value itself for a property without any.
 *
 * @param call - The transformation.
 * @param value - The value of the property.
 * @param metadata - The metadata of the class of the object that holds the property, if it has a class.
 * @param key - The name of the property in the class.
 * @param obj - The object that holds the property, which the functions receive.
 */
export function applyCustomTransforms(
  call: TransformCall,
  value: unknown,
  metadata: ClassMetadata | undefined,
  key: string,
  obj: AnyObject,
): unknown {
  if (metadata === undefined) return value;
  const transforms = metadata.direction(call.type).transforms.get(key);
  return transforms === undefined ? value : runTransforms(call, transforms, 0, value, key, obj);
}
