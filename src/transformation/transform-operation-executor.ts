import { DEFAULT_MAX_DEPTH } from '../constants/default-options.constant.js';
import { TransformationType } from '../constants/transformation-type.constant.js';
import type { AnyClass, AsyncTransformOptions, ClassTransformOptions } from '../interfaces/index.js';
import { type ClassMetadata, getClassMetadata } from '../metadata/class-metadata.js';
import { type AnyObject, classOf, defineValue, isObject, isPromise } from '../utils/index.js';
import {
  addTo,
  copyBuiltInValue,
  forEachElement,
  isBufferSource,
  isCollectionClass,
  NodeBuffer,
  toBuffer,
} from './built-in-values.js';
import { convertValue, copyURL, isConversionTarget, isStrictTarget } from './conversions.js';
import { applyCustomTransforms, type TransformCall } from './custom-transforms.js';
import { type DiscriminatedMetadata, discriminate, type Target, writeDiscriminator } from './discriminators.js';
import { PathWriter, readPath } from './path-writer.js';
import {
  checkInstanceSource,
  copyClassOf,
  isCollectionOf,
  isProtectedMember,
  newCollection,
  newInstance,
} from './instances.js';
import { KeyExtrasFinder } from './key-extras-finder.js';
import { checkMaxDepth, MaxDepthExceededError } from './max-depth-exceeded-error.js';
import { defineRecordValue, finishWalk, put, SKIPPED, type Walk, writeAtPath, writeProperty } from './object-writes.js';
import { Pending, settled, untilAborted } from './pending.js';
import { getPathProperties, getPropertyKeys, type KeyExtras } from './property-keys.js';
import { getValueType, isRecordSource, type ValueType } from './value-types.js';

/**
 * Runs one transformation.
 */
export class TransformOperationExecutor {
  readonly #transformationType: TransformationType;
  readonly #options: ClassTransformOptions;
  readonly #maxDepth: number;
  /** The objects, arrays, Sets and Maps being walked, to detect circular references. */
  #recursionStack = new Set<unknown>();
  /** How many objects, arrays, Sets and Maps are being walked. */
  #depth = 0;
  /** How many objects are being walked, Maps included: 0 for the value itself and the elements of its arrays. */
  #objectDepth = 0;
  /**
   * The class that `plainToInstance` makes instances of, when they are objects: the value it is given, and the
   * elements of its arrays, must then be objects, null or undefined.
   */
  readonly #instanceClass: AnyClass | undefined;
  /** Whether the transformation waits for the promises it meets: the async functions. */
  readonly #async: boolean;
  /** What the `@Transform` functions need from the transformation. */
  readonly #call: TransformCall;
  /** Set once an async transformation has failed or aborted: the work still to come is then skipped. */
  #stopped = false;
  /** The `exposeUnsetFields` option. */
  readonly #exposeUnsetFields: boolean;
  /** Whether the options turn on what `KeyExtrasFinder` looks for: else only the paths of a class can. */
  readonly #extrasByOptions: boolean;
  #keyExtras: KeyExtrasFinder | undefined;

  /**
   * @param rootClass - The class to transform the value given to the transform function into.
   * @param isAsync - Whether the transformation waits for the promises it meets.
   */
  constructor(
    transformationType: TransformationType,
    options: AsyncTransformOptions,
    rootClass: AnyClass | undefined,
    isAsync: boolean,
  ) {
    this.#transformationType = transformationType;
    this.#options = options;
    this.#maxDepth = checkMaxDepth(options.maxDepth ?? DEFAULT_MAX_DEPTH);
    const makesObjects = rootClass !== undefined && !isConversionTarget(rootClass);
    this.#instanceClass =
      makesObjects && transformationType === TransformationType.PLAIN_TO_CLASS ? rootClass : undefined;
    this.#async = isAsync;
    const later = isAsync ? this.#later.bind(this) : undefined;
    this.#call = { type: transformationType, options, signal: isAsync ? options.signal : undefined, later };
    this.#exposeUnsetFields = Boolean(options.exposeUnsetFields);
    this.#extrasByOptions = options.namingPolicy !== undefined || options.excludeExtraneousValues === true;
  }

  /** Runs an async transformation: the promise of the transformed value, once every promise in it has resolved. */
  transformAsync(value: unknown, cls: AnyClass | undefined): Promise<unknown> {
    const stop = (): void => {
      this.#stopped = true;
    };
    let result: unknown;
    try {
      result = this.transform(value, cls);
    } catch (error) {
      stop();
      throw error;
    }
    return untilAborted(Promise.resolve(settled(result)), this.#call.signal, stop);
  }

  transform(value: unknown, targetType?: Target): unknown {
    // A promise gives a promise of its transformed value, which an async transformation waits for.
    if (isPromise(value)) return this.#later(value, data => this.#transformRoot(data, targetType));
    return this.#transformRoot(value, targetType);
  }

  /**
   * Transforms the value given to the transformation, or the value of the promise given to it. A `Map` given without
   * a class holds entries to transform, as a `Map` held by a property does.
   */
  #transformRoot(value: unknown, targetType: Target): unknown {
    return this.#transformValue(value, targetType, undefined, targetType === undefined && value instanceof Map);
  }

  /**
   * Transforms a value that is no promise.
   *
   * @param arrayType - The class of the collection that the value fills, when it is an array or a `Set`.
   * @param isMap - Whether the value holds the entries of a `Map`, which the target is the class of the values of.
   * @param omittedKey - The discriminator property to leave out of a new instance.
   */
  #transformValue(
    value: unknown,
    targetType: Target,
    arrayType: AnyClass | undefined,
    isMap: boolean,
    omittedKey?: string,
  ): unknown {
    const instanceClass = this.#objectDepth === 0 ? this.#instanceClass : undefined;
    if (instanceClass !== undefined) {
      checkInstanceSource(value, instanceClass);
      if (isCollectionOf(value, instanceClass)) return this.#transformOwnCollection(value, instanceClass);
    }
    // Before the array path: an array of bytes becomes one Buffer, not an array of Buffers.
    if (!isMap && NodeBuffer !== undefined && targetType === NodeBuffer && isBufferSource(value, arrayType)) {
      return toBuffer(value, NodeBuffer);
    }
    if (Array.isArray(value) || value instanceof Set) {
      return this.#transformArray(value as readonly unknown[] | ReadonlySet<unknown>, targetType, arrayType);
    }
    let type = targetType;
    if (!isMap) {
      if (isStrictTarget(type)) {
        if (!isObject(value)) return value == null ? value : convertValue(type, value);
        // A URL given to URL, or to a subclass of it, is copied into that class.
        const url = copyURL(type, value);
        if (url !== undefined) return url;
        // Any other object is no string, number, boolean, date or URL: it is transformed as a value without a target,
        // which copies a Date and makes an object without a class of a plain object, for the validation to reject.
        type = undefined;
      }
      if (value instanceof Date) return new Date(value.valueOf());
      const copy = isObject(value) ? copyBuiltInValue(value) : undefined;
      if (copy !== undefined) return copy;
    }
    return isObject(value) ? this.#transformObject(value, type, isMap, omittedKey) : value;
  }

  /**
   * Transforms a `Map` or a `Set` given to `plainToInstance` with a class of its kind, by itself or in an array: into a
   * new instance of the class, made as `newCollection` makes it, whose entries or elements are its own, transformed as
   * values without a class, as those of a property that holds a `Map` or a `Set` are.
   */
  #transformOwnCollection(value: Map<unknown, unknown> | Set<unknown>, cls: AnyClass): unknown {
    if (value instanceof Set) return this.#transformArray(value, undefined, cls, true);
    this.#enter(value, true);
    try {
      return this.#transformEntries(
        value,
        undefined,
        newCollection(this.#options, cls, value) as Map<unknown, unknown>,
      );
    } finally {
      this.#leave(value, true);
    }
  }

  /**
   * Calls `then` with the value of a promise once it resolves, as deep in the transformation as the promise was: the
   * sync transformations leave promises as promises, of the result; the async ones wait for it, as a `Pending` value.
   */
  #later(value: PromiseLike<unknown>, then: (data: unknown) => unknown): unknown {
    const depth = this.#depth;
    const objectDepth = this.#objectDepth;
    const stack = this.#options.enableCircularCheck ? new Set(this.#recursionStack) : this.#recursionStack;
    const promise = Promise.resolve(value).then(data => {
      if (this.#stopped) return undefined;
      const saved = [this.#depth, this.#objectDepth, this.#recursionStack] as const;
      [this.#depth, this.#objectDepth, this.#recursionStack] = [depth, objectDepth, stack];
      try {
        return settled(then(data));
      } finally {
        [this.#depth, this.#objectDepth, this.#recursionStack] = saved;
      }
    });
    return this.#async ? new Pending(promise) : promise;
  }

  /**
   * `#later` for the value of a property or an element: a circular reference that the promise resolves to is left out
   * as the circular check leaves out a value, `SKIPPED` in an async transformation and undefined in the promise of a
   * sync one, or kept by instanceToInstance through `keep`.
   */
  #laterValue(
    value: PromiseLike<unknown>,
    then: (data: unknown) => unknown,
    keep?: (data: unknown) => unknown,
  ): unknown {
    return this.#later(value, data => {
      if (!this.#isCircular(data)) return then(data);
      if (this.#transformationType === TransformationType.CLASS_TO_CLASS) return keep === undefined ? data : keep(data);
      return this.#async ? SKIPPED : undefined;
    });
  }

  /**
   * Starts walking an object, an array, a `Set` or a `Map`: one level deeper, within the `maxDepth` option, and on
   * the stack of the circular check.
   */
  #enter(value: object, isObjectLevel: boolean): void {
    if (this.#depth >= this.#maxDepth) throw new MaxDepthExceededError(this.#maxDepth);
    this.#depth++;
    if (isObjectLevel) this.#objectDepth++;
    if (this.#options.enableCircularCheck) this.#recursionStack.add(value);
  }

  #leave(value: object, isObjectLevel: boolean): void {
    this.#depth--;
    if (isObjectLevel) this.#objectDepth--;
    if (this.#options.enableCircularCheck) this.#recursionStack.delete(value);
  }

  /** Tells a value that the circular check leaves out: an object being walked. */
  #isCircular(value: unknown): boolean {
    return this.#options.enableCircularCheck === true && this.#recursionStack.has(value);
  }

  /**
   * Transforms the elements of an array or a `Set` into a new collection, made as `newCollection` makes it: an array,
   * or a collection of the class that `arrayType` gives, transforming to a class, or of the class of the value, copying
   * it.
   *
   * @param isInstance - Whether the collection is the instance that `plainToInstance` makes, whose elements are data.
   */
  #transformArray(
    value: readonly unknown[] | ReadonlySet<unknown>,
    targetType: Target,
    arrayType: AnyClass | undefined,
    isInstance = false,
  ): unknown {
    const type = this.#transformationType;
    const collection = value as unknown[] | Set<unknown>;
    // Only Array, Set and their subclasses make collections.
    const cls =
      type === TransformationType.CLASS_TO_CLASS
        ? copyClassOf(collection)
        : type === TransformationType.PLAIN_TO_CLASS && isCollectionClass(arrayType)
          ? arrayType
          : undefined;
    const newValue =
      cls === undefined ? [] : (newCollection(this.#options, cls, collection) as unknown[] | Set<unknown>);
    // An async transformation fills the collection once its elements have resolved, in their order.
    const items: unknown[] | undefined = this.#async ? [] : undefined;
    this.#enter(value, isInstance);
    try {
      forEachElement(value, element => {
        // instanceToInstance keeps a circular reference as it is; the other transformations leave it out.
        const circular = this.#isCircular(element);
        if (circular && this.#transformationType !== TransformationType.CLASS_TO_CLASS) return;
        const item = circular ? element : this.#transformItem(element, targetType, newValue);
        if (items === undefined) addTo(newValue, item);
        else items.push(item);
      });
    } finally {
      this.#leave(value, isInstance);
    }
    if (items === undefined) return newValue;
    return new Pending(
      Promise.all(items.map(settled)).then(values => {
        for (const item of values) if (item !== SKIPPED) addTo(newValue, item);
        return newValue;
      }),
    );
  }

  /**
   * Transforms an element of an array or a `Set`, or a value of a record: into the class of the collection, or with
   * its discriminator, once it resolves for a promise.
   */
  #transformItem(item: unknown, targetType: Target, newCollection: object): unknown {
    if (isPromise(item)) return this.#laterValue(item, data => this.#transformItem(data, targetType, newCollection));
    return typeof targetType === 'object'
      ? this.#transformElement(item, targetType, newCollection)
      : this.#transformValue(item, targetType, undefined, item instanceof Map);
  }

  /**
   * Transforms an element of a collection whose `@Type` has a discriminator. Only an object can become an instance, so
   * the type function is asked for objects only.
   */
  #transformElement(element: unknown, metadata: DiscriminatedMetadata, newCollection: object): unknown {
    const defaultType =
      this.#transformationType === TransformationType.PLAIN_TO_CLASS && isObject(element)
        ? metadata.typeFunction({ newObject: newCollection, object: element, property: undefined })
        : undefined;
    const { type, omittedKey, written } = discriminate(this.#transformationType, metadata, element, defaultType);
    const result = this.#transformValue(element, type, undefined, element instanceof Map, omittedKey);
    if (written === undefined) return result;
    return result instanceof Pending
      ? this.#later(result.promise, data => writeDiscriminator(data, written))
      : writeDiscriminator(result, written);
  }

  #transformObject(value: AnyObject, targetType: Target, isMap: boolean, omittedKey: string | undefined): unknown {
    this.#enter(value, true);
    try {
      if (isMap) return this.#transformEntries(value, targetType);
      const cls = this.#getObjectClass(value, targetType);
      return this.#transformFields(value, cls, cls === undefined ? undefined : getClassMetadata(cls), omittedKey);
    } finally {
      this.#leave(value, true);
    }
  }

  /**
   * Transforms the entries of a `Map`, or of a plain object that holds them, into a `Map`, or into a plain object when
   * transforming to a plain object. Each value is transformed to the target as an element of an array is, with its
   * discriminator: the keys are data, which the decorators of the class of the values never apply to. A `Map` that
   * `instanceToInstance` copies keeps its class, made as `newCollection` makes it.
   *
   * @param newMap - The new `Map`, when the class of the value does not give it.
   */
  #transformEntries(value: object, targetType: Target, newMap?: Map<unknown, unknown>): unknown {
    const type = this.#transformationType;
    const map = value instanceof Map ? (value as Map<unknown, unknown>) : undefined;
    const copy =
      type === TransformationType.CLASS_TO_CLASS && map !== undefined
        ? (newCollection(this.#options, copyClassOf(map), map) as Map<unknown, unknown>)
        : undefined;
    const newValue = type === TransformationType.CLASS_TO_PLAIN ? {} : (newMap ?? copy ?? new Map<unknown, unknown>());
    const walk: Walk = { value: value as AnyObject, newValue, cls: undefined, metadata: undefined, writes: undefined };
    for (const key of map === undefined ? Object.keys(value) : [...map.keys()]) {
      // A key named __proto__ would set the prototype of the new object: only a Map keeps such an entry.
      if (key === '__proto__' && !(newValue instanceof Map)) continue;
      const item = map === undefined ? (value as AnyObject)[key as string] : map.get(key);
      if (!this.#isCircular(item)) this.#write(walk, key, this.#transformItem(item, targetType, newValue));
      // instanceToInstance keeps a circular reference as it is; the other transformations leave it out.
      else if (type === TransformationType.CLASS_TO_CLASS) put(newValue, key, item);
    }
    return finishWalk(walk);
  }

  /**
   * Transforms the properties of an object into a new instance of its class, or into a plain object.
   */
  #transformFields(
    value: AnyObject,
    cls: AnyClass | undefined,
    metadata: ClassMetadata | undefined,
    omittedKey: string | undefined,
  ): unknown {
    const type = this.#transformationType;
    const toPlain = type === TransformationType.CLASS_TO_PLAIN;
    const newValue: AnyObject =
      !toPlain && cls !== undefined && cls !== Object ? newInstance(this.#options, cls, value) : {};
    const extras =
      this.#extrasByOptions || metadata?.hasPaths === true
        ? (this.#keyExtras ??= new KeyExtrasFinder(type, this.#options)).find(cls, metadata, newValue)
        : undefined;
    const walk: Walk = { value, newValue, cls, metadata, writes: undefined };
    const keys = getPropertyKeys(metadata, value, type, this.#options, extras);
    for (const [key, newKey] of keys) {
      // A property named __proto__ would set the prototype of the new object, unless the class of the object is Map.
      if (key === omittedKey || (newKey === '__proto__' && !(newValue instanceof Map))) continue;
      // Only the instance of a class has members to protect: a plain object takes any key but __proto__.
      if (!toPlain && cls !== undefined && cls !== Object && isProtectedMember(newValue, newKey)) continue;
      // Read the property once: a getter runs once.
      this.#transformProperty(walk, key, newKey, value[key]);
    }
    if (extras !== undefined && extras.paths.length > 0) this.#transformPaths(walk, keys, extras);
    return finishWalk(walk);
  }

  /**
   * Transforms the properties at a path: read from the nested plain objects of the value, or written into new ones
   * after the other properties.
   */
  #transformPaths(walk: Walk, keys: ReadonlyMap<string, string>, extras: KeyExtras): void {
    const { value, newValue } = walk;
    const type = this.#transformationType;
    const writer =
      type === TransformationType.CLASS_TO_PLAIN ? new PathWriter(newValue as AnyObject, extras.cls, keys) : undefined;
    for (const { propertyName, options } of getPathProperties(extras.metadata, type, this.#options, extras.paths)) {
      if (writer === undefined) {
        const found = readPath(value, options.path);
        if (found.found) this.#transformProperty(walk, options.path[0], propertyName, found.value);
        continue;
      }
      const finalValue = this.#propertyValue(walk, propertyName, propertyName, value[propertyName]);
      if (finalValue === SKIPPED) continue;
      writeAtPath(walk, writer, propertyName, options.path, finalValue, this.#exposeUnsetFields);
    }
  }

  /**
   * The class of the new object: the target, or else the class of the value. Only an array or a `Set` fills a
   * collection: any other object, even one that inherits from Array such as `{ '100000000': 'x', __proto__: [] }`,
   * becomes a plain object, which cannot turn into a huge sparse array (prevent-array-bomb.spec.ts).
   */
  #getObjectClass(value: AnyObject, targetType: Target): AnyClass | undefined {
    let cls = typeof targetType === 'function' ? targetType : undefined;
    // From the prototype: a property named constructor, which a plain object or an instance may hold, is data.
    const valueClass = classOf(value);
    if (!cls && valueClass !== Object) cls = valueClass;
    return isCollectionClass(cls) ? undefined : cls;
  }

  /**
   * Transforms the property `key` of an object, whose value is `rawValue`, and sets the result on the new object under
   * `newKey`.
   */
  #transformProperty(walk: Walk, key: string, newKey: string, rawValue: unknown): void {
    const finalValue = this.#propertyValue(walk, key, newKey, rawValue);
    if (finalValue !== SKIPPED) this.#write(walk, newKey, finalValue);
  }

  /**
   * Sets the new value of a property, or of a `Map` entry, on the new object: an undefined value only with
   * `exposeUnsetFields`.
   */
  #write(walk: Walk, newKey: unknown, finalValue: unknown): void {
    // The sync transformations, which never wait for a value, write it at once.
    if (this.#async) writeProperty(walk, newKey, finalValue, this.#exposeUnsetFields);
    else if (finalValue !== undefined || this.#exposeUnsetFields) put(walk.newValue, newKey, finalValue);
  }

  /**
   * The new value of the property `key` of an object, whose value is `rawValue`; or `SKIPPED` for a circular reference
   * that the transformation leaves out.
   */
  #propertyValue(walk: Walk, key: string, newKey: string, rawValue: unknown): unknown {
    const { value, metadata } = walk;
    const type = this.#transformationType;
    // The name of the property in the class, which its decorators know: the new name when transforming to a class.
    const propertyName = type === TransformationType.PLAIN_TO_CLASS ? newKey : key;
    // Never call the functions of the source when transforming to a class (typestack/class-transformer#596);
    // otherwise a method gives what it returns.
    const subValue =
      typeof rawValue === 'function' && type !== TransformationType.PLAIN_TO_CLASS
        ? (rawValue.call(value) as unknown)
        : rawValue;
    if (this.#isCircular(subValue)) {
      if (type !== TransformationType.CLASS_TO_CLASS) return SKIPPED;
      return applyCustomTransforms(this.#call, subValue, metadata, key, value);
    }
    return type === TransformationType.CLASS_TO_PLAIN
      ? this.#toPlainValue(walk, propertyName, rawValue, subValue)
      : this.#toClassValue(walk, propertyName, newKey, subValue);
  }

  /**
   * The value of a property transformed to a plain object: the custom transformations first, then the type. The
   * async transformations give the functions what a promise resolves to.
   */
  #toPlainValue(walk: Walk, propertyName: string, rawValue: unknown, subValue: unknown): unknown {
    if (this.#async && isPromise(rawValue)) {
      return this.#laterValue(rawValue, data => this.#toPlainValue(walk, propertyName, data, data));
    }
    const transformed = applyCustomTransforms(this.#call, rawValue, walk.metadata, propertyName, walk.value);
    // No custom transformation changed the value: transform the value itself, for a method what it returns.
    if (transformed === rawValue) return this.#typedValue(walk, propertyName, subValue);
    const valueType = getValueType(this.#transformationType, this.#options, walk, propertyName, subValue);
    return transformed instanceof Pending
      ? this.#later(transformed.promise, data => this.#transformTyped(data, valueType))
      : this.#transformTyped(transformed, valueType);
  }

  /**
   * The value of a property transformed to a class: the type first, then the custom transformations. The async
   * transformations transform what a promise resolves to.
   */
  #toClassValue(walk: Walk, propertyName: string, newKey: string, subValue: unknown): unknown {
    if (this.#async && isPromise(subValue)) {
      return this.#laterValue(
        subValue,
        data => this.#toClassValue(walk, propertyName, newKey, data),
        data => applyCustomTransforms(this.#call, data, walk.metadata, propertyName, walk.value),
      );
    }
    const { cls, newValue } = walk;
    // Without a value, exposeDefaultValues keeps the initializer of the new instance, which the custom
    // transformations then receive as they would receive a value.
    const typed =
      subValue === undefined &&
      this.#options.exposeDefaultValues &&
      cls !== undefined &&
      cls !== Object &&
      !(newValue instanceof Map)
        ? newValue[newKey]
        : this.#typedValue(walk, propertyName, subValue);
    return typed instanceof Pending
      ? this.#later(typed.promise, data =>
          applyCustomTransforms(this.#call, data, walk.metadata, propertyName, walk.value),
        )
      : applyCustomTransforms(this.#call, typed, walk.metadata, propertyName, walk.value);
  }

  /**
   * Transforms the value of a property with its type, and with a discriminator writes the name of its subtype. A
   * promise is transformed once it resolves, so that the type applies to its value: the subtype its discriminator
   * names, a conversion, a `Map`.
   */
  #typedValue(walk: Walk, propertyName: string, value: unknown): unknown {
    if (isPromise(value)) return this.#laterValue(value, data => this.#typedValue(walk, propertyName, data));
    const valueType = getValueType(this.#transformationType, this.#options, walk, propertyName, value);
    const result = this.#transformTyped(value, valueType);
    const { written } = valueType;
    if (written === undefined) return result;
    return result instanceof Pending
      ? this.#later(result.promise, data => writeDiscriminator(data, written))
      : writeDiscriminator(result, written);
  }

  #transformTyped(value: unknown, { type, collection, isMap, isRecord, omittedKey }: ValueType): unknown {
    if (isRecord) return this.#transformRecord(value, type);
    // Only an array or a Set fills the collection of the property, a Set as an array does.
    const arrayType = Array.isArray(value) || value instanceof Set ? collection : undefined;
    return this.#transformValue(value, type, arrayType, isMap, omittedKey);
  }

  /**
   * Transforms a record into a new plain object with its keys, each value transformed to the type as an element of an
   * array is. A value that is no record, such as an array or a `Map`, is transformed as a value without a type, for the
   * validation to reject.
   */
  #transformRecord(value: unknown, targetType: Target): unknown {
    if (!isRecordSource(value)) return this.#transformValue(value, undefined, undefined, value instanceof Map);
    const record: AnyObject = {};
    const walk: Walk = { value, newValue: record, cls: undefined, metadata: undefined, writes: undefined };
    this.#enter(value, true);
    try {
      for (const key of Object.keys(value)) {
        // A key named __proto__ would set the prototype of an object: it is left out, as in objects without a class.
        if (key === '__proto__') continue;
        const item = value[key];
        if (!this.#isCircular(item))
          defineRecordValue(walk, record, key, this.#transformItem(item, targetType, record));
        else if (this.#transformationType === TransformationType.CLASS_TO_CLASS) defineValue(record, key, item);
      }
    } finally {
      this.#leave(value, true);
    }
    return finishWalk(walk);
  }
}
