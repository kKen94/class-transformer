import type { ClassConstructor, ClassTransformOptions } from '../interfaces/index.js';
import * as transformFunctions from './transform-functions.js';

/**
 * The transform functions as methods, for code that prefers an instance.
 */
export class ClassTransformer {
  /**
   * Converts a class instance to a plain object. Also works with arrays.
   */
  instanceToPlain<T extends Record<string, any>>(object: T[], options?: ClassTransformOptions): Record<string, any>[];
  instanceToPlain<T extends Record<string, any>>(object: T, options?: ClassTransformOptions): Record<string, any>;
  instanceToPlain(object: unknown, options?: ClassTransformOptions): Record<string, any> | Record<string, any>[] {
    return transformFunctions.instanceToPlain(object, options);
  }

  /**
   * Converts a plain object to an instance of the given class. Also works with arrays.
   */
  plainToInstance<T extends Record<string, any>, V>(
    cls: ClassConstructor<T>,
    plain: V[],
    options?: ClassTransformOptions
  ): T[];
  plainToInstance<T extends Record<string, any>, V>(
    cls: ClassConstructor<T>,
    plain: V,
    options?: ClassTransformOptions
  ): T;
  plainToInstance<T extends Record<string, any>>(
    cls: ClassConstructor<T>,
    plain: unknown,
    options?: ClassTransformOptions
  ): T | T[] {
    return transformFunctions.plainToInstance(cls, plain, options);
  }

  /**
   * Converts a class instance to a new instance of its class. Also works with arrays.
   */
  instanceToInstance<T>(object: T[], options?: ClassTransformOptions): T[];
  instanceToInstance<T>(object: T, options?: ClassTransformOptions): T;
  instanceToInstance<T>(object: T | T[], options?: ClassTransformOptions): T | T[] {
    return transformFunctions.instanceToInstance(object, options);
  }
}
