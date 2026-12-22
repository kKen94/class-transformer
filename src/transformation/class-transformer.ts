import { TransformationType } from '../constants/transformation-type.constant.js';
import type {
  AsyncTransformOptions,
  ClassConstructor,
  ClassTransformOptions,
  ConversionTarget,
} from '../interfaces/index.js';
import * as transformFunctions from './transform-functions.js';
import { runTransformation, runTransformationAsync } from './run-transformation.js';

/**
 * The transform functions as methods, for code that prefers an instance.
 */
export class ClassTransformer {
  /**
   * Converts a class instance to a plain object, or an array of instances, mutable or read-only, to an array of plain
   * objects.
   */
  instanceToPlain(object: readonly unknown[], options?: ClassTransformOptions): Record<string, unknown>[];
  instanceToPlain(object: unknown, options?: ClassTransformOptions): Record<string, unknown>;
  instanceToPlain(
    object: unknown,
    options?: ClassTransformOptions,
  ): Record<string, unknown> | Record<string, unknown>[] {
    return transformFunctions.instanceToPlain(object, options);
  }

  /**
   * Converts a plain object to an instance of the given class, or an array of plain objects, mutable or read-only, to
   * an array of instances.
   *
   * A class whose instances are objects is made from objects: given anything else, or an array with anything else, the
   * method throws a `TypeError`, and its types accept objects, arrays, `null` and `undefined` only. `null` and
   * `undefined` are returned as they are, which the result type tells. A built-in object, such as a `Date` or a `URL`,
   * is copied as in a property whose `@Type` gives the class: a date given to `Date` or to a subclass of it, or a URL
   * given to `URL` or to a subclass of it, is copied into that class, and any other object as without the class. The
   * classes of {@link ConversionTarget}, such as `Number`, `Date` and `URL`, take values of any type, which they
   * convert as `@Type` does: a value they cannot convert is returned as it is, so their result is `unknown`.
   */
  plainToInstance(
    cls: ClassConstructor<unknown> & ConversionTarget,
    plain: readonly unknown[],
    options?: ClassTransformOptions,
  ): unknown[];
  plainToInstance(
    cls: ClassConstructor<unknown> & ConversionTarget,
    plain: unknown,
    options?: ClassTransformOptions,
  ): unknown;
  plainToInstance<T>(cls: ClassConstructor<T>, plain: readonly unknown[], options?: ClassTransformOptions): T[];
  plainToInstance<T, V extends object | null | undefined>(
    cls: ClassConstructor<T>,
    plain: V,
    options?: ClassTransformOptions,
  ): T | Extract<V, null | undefined>;
  plainToInstance(cls: ClassConstructor<unknown>, plain: unknown, options?: ClassTransformOptions): unknown {
    return runTransformation(TransformationType.PLAIN_TO_CLASS, plain, cls, options);
  }

  /**
   * Converts a class instance to a new instance of its class, or an array of instances, mutable or read-only, to a new
   * array of instances, as `instanceToInstance` does: the copy of an instance of a subclass of `Array`, `Set`, `Map`,
   * `Date` or `URL` keeps its class and its own properties, transformed with the decorators of the subclass.
   */
  instanceToInstance<T extends unknown[]>(object: T, options?: ClassTransformOptions): T;
  instanceToInstance<T>(object: readonly T[], options?: ClassTransformOptions): T[];
  instanceToInstance<T>(object: T, options?: ClassTransformOptions): T;
  instanceToInstance(object: unknown, options?: ClassTransformOptions): unknown {
    return transformFunctions.instanceToInstance(object, options);
  }

  /**
   * Converts a class instance to a plain object, or an array of instances to an array of plain objects, once every
   * promise it meets has resolved, as `instanceToPlainAsync` does.
   */
  instanceToPlainAsync(object: readonly unknown[], options?: AsyncTransformOptions): Promise<Record<string, unknown>[]>;
  instanceToPlainAsync(object: unknown, options?: AsyncTransformOptions): Promise<Record<string, unknown>>;
  instanceToPlainAsync(
    object: unknown,
    options?: AsyncTransformOptions,
  ): Promise<Record<string, unknown> | Record<string, unknown>[]> {
    return transformFunctions.instanceToPlainAsync(object, options);
  }

  /**
   * Converts a plain object to an instance of the given class, or an array of plain objects to an array of instances,
   * once every promise it meets has resolved, as `plainToInstanceAsync` does.
   */
  plainToInstanceAsync(
    cls: ClassConstructor<unknown> & ConversionTarget,
    plain: readonly unknown[],
    options?: AsyncTransformOptions,
  ): Promise<unknown[]>;
  plainToInstanceAsync(
    cls: ClassConstructor<unknown> & ConversionTarget,
    plain: unknown,
    options?: AsyncTransformOptions,
  ): Promise<unknown>;
  plainToInstanceAsync<T>(
    cls: ClassConstructor<T>,
    plain: readonly unknown[],
    options?: AsyncTransformOptions,
  ): Promise<T[]>;
  plainToInstanceAsync<T, V extends object | null | undefined>(
    cls: ClassConstructor<T>,
    plain: V,
    options?: AsyncTransformOptions,
  ): Promise<T | Extract<V, null | undefined>>;
  plainToInstanceAsync(
    cls: ClassConstructor<unknown>,
    plain: unknown,
    options?: AsyncTransformOptions,
  ): Promise<unknown> {
    return runTransformationAsync(TransformationType.PLAIN_TO_CLASS, plain, cls, options);
  }

  /**
   * Converts a class instance to a new instance of its class, or an array of instances to a new array of instances,
   * once every promise it meets has resolved, as `instanceToInstanceAsync` does.
   */
  instanceToInstanceAsync<T extends unknown[]>(object: T, options?: AsyncTransformOptions): Promise<T>;
  instanceToInstanceAsync<T>(object: readonly T[], options?: AsyncTransformOptions): Promise<T[]>;
  instanceToInstanceAsync<T>(object: T, options?: AsyncTransformOptions): Promise<T>;
  instanceToInstanceAsync(object: unknown, options?: AsyncTransformOptions): Promise<unknown> {
    return transformFunctions.instanceToInstanceAsync(object, options);
  }
}
