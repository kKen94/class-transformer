import type { TransformationType } from '../constants/transformation-type.constant.js';
import type {
  ClassTransformOptions,
  PlatformAbortSignal,
  TransformFnParams,
  TransformMetadata,
} from '../interfaces/index.js';
import type { ClassView } from '../metadata/class-view.js';
import { type AnyObject, isPromise } from '../utils/index.js';
import type { ForeignValues } from './foreign-values.js';
import type { Walk } from './object-writes.js';

/** What the functions that the decorators give a property need from the transformation that calls them. */
export interface TransformCall {
  /** The direction of the transformation. */
  readonly type: TransformationType;
  /** The options of the transformation. */
  readonly options: ClassTransformOptions;
  /** The `signal` option of an async transformation. */
  readonly signal: PlatformAbortSignal | undefined;
  /** Tells the promises that the transformation reads. */
  readonly foreign: ForeignValues;
  /**
   * Calls a function with the value of a promise once it resolves, in an async transformation, which waits for the
   * promises that the functions return; undefined in a sync one, which cannot.
   */
  readonly later: ((value: PromiseLike<unknown>, then: (data: unknown) => unknown) => unknown) | undefined;
}

/** What a function receives of a property: its value, its name in the class and the object that holds it. */
function paramsOf(
  { type, options, signal }: TransformCall,
  value: unknown,
  key: string,
  obj: AnyObject,
): TransformFnParams {
  return { value, key, obj, type, options, context: options.context, signal };
}

/**
 * Tells whether the condition of an `@Exclude` leaves a property out of the object that holds it. A condition that
 * returns a promise throws a `TypeError`: taken for true, it would leave the property out of every object.
 *
 * @param call - The transformation.
 * @param value - The value of the property, as the object holds it.
 * @param view - What the decorators of the class of the object say, if it has a class.
 * @param key - The name of the property in the class.
 * @param obj - The object that holds the property, which the condition receives.
 */
export function isExcluded(
  call: TransformCall,
  value: unknown,
  view: ClassView | undefined,
  key: string,
  obj: AnyObject,
): boolean {
  // plainToInstance does not ask the conditions of instanceToPlain about what it wrote: what is there went out.
  const conditions = view?.names === call.type ? view.conditions?.get(key) : undefined;
  if (conditions === undefined) return false;
  return conditions.some(condition => {
    const answer: unknown = condition.isExcluded(paramsOf(call, value, key, obj));
    if (!isPromise(answer)) return Boolean(answer);
    throw new TypeError(
      `The condition of @Exclude() on ${condition.target.name}.${key} returned a promise: it must return a boolean.`,
    );
  });
}

/** Tells a class, which only `new` calls, from the other functions: its prototype cannot be replaced. */
function isClass(value: object): boolean {
  return Object.getOwnPropertyDescriptor(value, 'prototype')?.writable === false;
}

/**
 * The value that a property gives to a plain object once its `@Transform` functions have run. An `@Expose` on a method,
 * or on a property that holds another function, calls it for what it returns; any other function stays one, and plain
 * objects go without it.
 *
 * @param walk - The object that holds the property.
 * @param property - The name of the property in the class.
 * @param value - The value of the property.
 */
export function callExposed({ value: object, view }: Walk, property: string, value: unknown): unknown {
  if (typeof value !== 'function' || view?.exposed.has(property) !== true || isClass(value)) return value;
  return value.call(object) as unknown;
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
  const { foreign, later } = call;
  for (const [index, { target, transformFn }] of transforms.entries()) {
    if (index < start) continue;
    if (later !== undefined && foreign.isAwaited(value)) {
      return later(value, data => runTransforms(call, transforms, index, data, key, obj));
    }
    const received = value;
    value = transformFn(paramsOf(call, value, key, obj));
    if (later === undefined && value !== received && foreign.isAwaited(value)) {
      throw new TypeError(
        `@Transform() of ${target.name}.${key} returned a promise: use plainToInstanceAsync, instanceToPlainAsync ` +
          'or instanceToInstanceAsync.',
      );
    }
  }
  return later !== undefined && foreign.isAwaited(value) ? later(value, data => data) : value;
}

/**
 * The value of a property once the `@Transform` functions that apply have run on it: the value itself for a property
 * without any.
 *
 * @param call - The transformation.
 * @param value - The value of the property.
 * @param view - What the decorators of the class of the object that holds the property say, if it has a class.
 * @param key - The name of the property in the class.
 * @param obj - The object that holds the property, which the functions receive.
 */
export function applyCustomTransforms(
  call: TransformCall,
  value: unknown,
  view: ClassView | undefined,
  key: string,
  obj: AnyObject,
): unknown {
  const transforms = view?.transforms.get(key);
  return transforms === undefined ? value : runTransforms(call, transforms, 0, value, key, obj);
}
