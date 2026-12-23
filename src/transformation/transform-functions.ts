import { TransformationType } from '../constants/transformation-type.constant.js';
import type {
  AbstractClass,
  AnyClass,
  AsyncTransformOptions,
  ClassTransformOptions,
  ClosedClass,
  ConversionTarget,
} from '../interfaces/index.js';
import { runTransformation, runTransformationAsync } from './run-transformation.js';

/**
 * Converts a class instance to a plain object, or an array of instances, mutable or read-only, to an array of plain
 * objects. A `bigint` becomes its decimal text, since JSON has none.
 *
 * An instance of a class without decorators that has a `toJSON` method gives what `toJSON()` returns, transformed in
 * turn, as `JSON.stringify` writes it: given such a value, as the `ObjectId` of a database driver, the function returns
 * what that is, a string here, although its type says a plain object, and given a date it returns a date.
 *
 * A promise in the value becomes a promise of its transformed value, and a `@Transform` function that returns a promise
 * of its own throws a `TypeError`: {@link instanceToPlainAsync} waits for them.
 */
export function instanceToPlain(object: readonly unknown[], options?: ClassTransformOptions): Record<string, unknown>[];
export function instanceToPlain(object: unknown, options?: ClassTransformOptions): Record<string, unknown>;
export function instanceToPlain(object: unknown, options?: ClassTransformOptions): unknown {
  return runTransformation(TransformationType.CLASS_TO_PLAIN, object, undefined, options);
}

/**
 * Converts a plain object to an instance of the given class, or an array of plain objects, mutable or read-only, to an
 * array of instances. A class with `@Discriminator`, which may be abstract, gives an instance of the subclass that the
 * plain object names, or throws a {@link DiscriminatorError}.
 *
 * A class whose instances are objects is made from objects: given anything else, or an array with anything else, the
 * function throws a {@link TransformationError}, and its types accept objects, arrays, `null` and `undefined` only.
 * `null` and `undefined` are returned as they are, which the result type tells. A built-in object, such as a `Date` or
 * a `URL`, is copied as in a property whose `@Type` gives the class: a date given to `Date` or to a subclass of it, or a
 * URL given to `URL` or to a subclass of it, is copied into that class, and any other object as without the class.
 *
 * A `Map` or a `Set` given with its class, or a subclass of it, becomes a new instance of that class, made as
 * {@link instanceToInstance} makes the copies of collections, that holds only its entries or elements, transformed as
 * those of a property that holds one: its other properties keep what its constructor, or the `createInstance` option,
 * gives them. Given with another class, a `Set` gives an array of its instances, and a `Map` throws the same error as a
 * value that is no object: its entries could be the properties of an instance, or instances.
 *
 * The classes of {@link ConversionTarget}, such as `Number`, `Date` and `URL`, take values of any type, which they
 * convert as `@Type` does: a value they cannot convert is returned as it is, so their result is `unknown`.
 *
 * An instance of another class, without decorators and with a `toJSON` method, such as the document of a database, gives
 * the properties that the class exposes. Its other own properties come from what `toJSON()` returns, and those that this
 * lacks are left out.
 *
 * A promise in the value becomes a promise of its transformed value, and a `@Transform` function that returns a promise
 * of its own throws a `TypeError`: {@link plainToInstanceAsync} waits for them.
 */
export function plainToInstance(
  cls: (AnyClass | BigIntConstructor) & ConversionTarget,
  plain: readonly unknown[],
  options?: ClassTransformOptions,
): unknown[];
export function plainToInstance(
  cls: (AnyClass | BigIntConstructor) & ConversionTarget,
  plain: unknown,
  options?: ClassTransformOptions,
): unknown;
export function plainToInstance<T>(
  cls: AbstractClass<T>,
  plain: readonly unknown[],
  options?: ClassTransformOptions,
): T[];
export function plainToInstance<T, V extends object | null | undefined>(
  cls: AbstractClass<T>,
  plain: V,
  options?: ClassTransformOptions,
): T | Extract<V, null | undefined>;
export function plainToInstance<T>(
  cls: ClosedClass<T>,
  plain: readonly unknown[],
  options?: ClassTransformOptions,
): T[];
export function plainToInstance<T, V extends object | null | undefined>(
  cls: ClosedClass<T>,
  plain: V,
  options?: ClassTransformOptions,
): T | Extract<V, null | undefined>;
export function plainToInstance(
  cls: AnyClass | BigIntConstructor,
  plain: unknown,
  options?: ClassTransformOptions,
): unknown {
  return runTransformation(TransformationType.PLAIN_TO_CLASS, plain, cls, options);
}

/**
 * Converts a class instance to a new instance of its class, or an array of instances, mutable or read-only, to a new
 * array of instances. The instances of classes without decorators that it holds are kept as they are, the same in the
 * copy, unless they are of the class of a value given to the function, a `@Type` names their class, or they hold
 * something to transform. One that has no own properties, or whose class makes no instance without arguments, is always
 * kept, also when it is the value given, unless `createInstance` makes the instance.
 *
 * An array, a `Set` or a `Map`, or an instance of a subclass of them, becomes a new collection of the same class that
 * holds the copies of its elements or entries: those that the constructor of a subclass adds are removed first. The copy
 * of an instance of a subclass then gets the other own properties of the instance, transformed with the decorators of
 * the subclass as those of any other instance are: the indices of an array are its elements, never its properties. A
 * date or a URL keeps its class too: the copy of an instance of a subclass of `Date` or `URL` is made by the constructor
 * of its class, called with the time value or the `href`, never by the `createInstance` option, and then gets the own
 * properties of the instance, which only the decorators of its class leave out, never the options that choose the
 * properties of objects or name them.
 *
 * A promise in the value becomes a promise of its transformed value, and a `@Transform` function that returns a promise
 * of its own throws a `TypeError`: {@link instanceToInstanceAsync} waits for them.
 */
export function instanceToInstance<T extends unknown[]>(object: T, options?: ClassTransformOptions): T;
export function instanceToInstance<T>(object: readonly T[], options?: ClassTransformOptions): T[];
export function instanceToInstance<T>(object: T, options?: ClassTransformOptions): T;
export function instanceToInstance(object: unknown, options?: ClassTransformOptions): unknown {
  return runTransformation(TransformationType.CLASS_TO_CLASS, object, undefined, options);
}

/**
 * Converts a class instance to a plain object, or an array of instances to an array of plain objects, as
 * {@link instanceToPlain} does, once every promise it meets has resolved: a promise in the value, or one that a
 * `@Transform` function returns, gives the value it resolves to. The `signal` option aborts the work.
 */
export function instanceToPlainAsync(
  object: readonly unknown[],
  options?: AsyncTransformOptions,
): Promise<Record<string, unknown>[]>;
export function instanceToPlainAsync(
  object: unknown,
  options?: AsyncTransformOptions,
): Promise<Record<string, unknown>>;
export function instanceToPlainAsync(object: unknown, options?: AsyncTransformOptions): Promise<unknown> {
  return runTransformationAsync(TransformationType.CLASS_TO_PLAIN, object, undefined, options);
}

/**
 * Converts a plain object to an instance of the given class, or an array of plain objects to an array of instances,
 * as {@link plainToInstance} does, once every promise it meets has resolved: a promise in the value, or one that a
 * `@Transform` function returns, gives the value it resolves to. The `signal` option aborts the work.
 */
export function plainToInstanceAsync(
  cls: (AnyClass | BigIntConstructor) & ConversionTarget,
  plain: readonly unknown[],
  options?: AsyncTransformOptions,
): Promise<unknown[]>;
export function plainToInstanceAsync(
  cls: (AnyClass | BigIntConstructor) & ConversionTarget,
  plain: unknown,
  options?: AsyncTransformOptions,
): Promise<unknown>;
export function plainToInstanceAsync<T>(
  cls: AbstractClass<T>,
  plain: readonly unknown[],
  options?: AsyncTransformOptions,
): Promise<T[]>;
export function plainToInstanceAsync<T, V extends object | null | undefined>(
  cls: AbstractClass<T>,
  plain: V,
  options?: AsyncTransformOptions,
): Promise<T | Extract<V, null | undefined>>;
export function plainToInstanceAsync<T>(
  cls: ClosedClass<T>,
  plain: readonly unknown[],
  options?: AsyncTransformOptions,
): Promise<T[]>;
export function plainToInstanceAsync<T, V extends object | null | undefined>(
  cls: ClosedClass<T>,
  plain: V,
  options?: AsyncTransformOptions,
): Promise<T | Extract<V, null | undefined>>;
export function plainToInstanceAsync(
  cls: AnyClass | BigIntConstructor,
  plain: unknown,
  options?: AsyncTransformOptions,
): Promise<unknown> {
  return runTransformationAsync(TransformationType.PLAIN_TO_CLASS, plain, cls, options);
}

/**
 * Converts a class instance to a new instance of its class, or an array of instances to a new array of instances, as
 * {@link instanceToInstance} does, once every promise it meets has resolved: a promise in the value, or one that a
 * `@Transform` function returns, gives the value it resolves to. The copy of an instance of a subclass of `Array`,
 * `Set` or `Map` gets the other own properties of the instance once its elements or entries have resolved. The
 * `signal` option aborts the work.
 */
export function instanceToInstanceAsync<T extends unknown[]>(object: T, options?: AsyncTransformOptions): Promise<T>;
export function instanceToInstanceAsync<T>(object: readonly T[], options?: AsyncTransformOptions): Promise<T[]>;
export function instanceToInstanceAsync<T>(object: T, options?: AsyncTransformOptions): Promise<T>;
export function instanceToInstanceAsync(object: unknown, options?: AsyncTransformOptions): Promise<unknown> {
  return runTransformationAsync(TransformationType.CLASS_TO_CLASS, object, undefined, options);
}
