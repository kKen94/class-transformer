import { DEFAULT_MAX_DEPTH } from '../constants/default-options.constant.js';
import { TransformationType } from '../constants/transformation-type.constant.js';
import type { AnyClass, AsyncTransformOptions, ClassTransformOptions } from '../interfaces/index.js';
import { getClassMetadata } from '../metadata/class-metadata.js';
import type { ClassView, PlainPath } from '../metadata/class-view.js';
import { type AnyObject, classOf, defineValue, isObject, isPromise } from '../utils/index.js';
import {
  addOnceSettled,
  addTo,
  copyBuiltInValue,
  forEachElement,
  hasOwnState,
  isBufferSource,
  isCollectionClass,
  NodeBuffer,
  toBuffer,
} from './built-in-values.js';
import { convertValue, copyDateOrURL, isConversionTarget, isStrictTarget } from './conversions.js';
import { applyCustomTransforms, type TransformCall } from './custom-transforms.js';
import { type DiscriminatedMetadata, discriminate, type Target, writeDiscriminator } from './discriminators.js';
import { PathWriter, readPath } from './path-writer.js';
import {
  checkInstanceSource,
  copyClassOf,
  isCollectionOf,
  isCollectionSubclass,
  newCollection,
  newInstance,
  objectClassOf,
  takesKey,
} from './instances.js';
import { KeyExtrasFinder } from './key-extras-finder.js';
import { checkMaxDepth, MaxDepthExceededError } from './max-depth-exceeded-error.js';
import {
  defineRecordValue,
  finishWalk,
  newWalk,
  put,
  SKIPPED,
  type Walk,
  writeAtPath,
  writeProperty,
} from './object-writes.js';
import { Pending, settled } from './pending.js';
import { getPropertyKeys, getStateKeys } from './property-keys.js';
import { getValueType, isRecordSource, type ValueType } from './value-types.js';

/**
 * Runs one transformation.
 */
export class TransformOperationExecutor {
  readonly #transformationType: TransformationType;
  /** Whether the transformation makes plain values: `instanceToPlain`. */
  readonly #toPlain: boolean;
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
  /** What the decorators of the class of the last object say: the elements of an array mostly have one class. */
  #lastView: ClassView | undefined;
  /** Finds what else chooses the keys of the instances of classes, when an option turns it on. */
  readonly #keyExtras: KeyExtrasFinder | undefined;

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
    this.#toPlain = transformationType === TransformationType.CLASS_TO_PLAIN;
    this.#options = options;
    this.#maxDepth = checkMaxDepth(options.maxDepth ?? DEFAULT_MAX_DEPTH);
    const makesObjects = rootClass !== undefined && !isConversionTarget(rootClass);
    this.#instanceClass =
      makesObjects && transformationType === TransformationType.PLAIN_TO_CLASS ? rootClass : undefined;
    this.#async = isAsync;
    const later = isAsync ? this.#later.bind(this) : undefined;
    this.#call = { type: transformationType, options, signal: isAsync ? options.signal : undefined, later };
    this.#exposeUnsetFields = Boolean(options.exposeUnsetFields);
    const hasKeyExtras =
      options.namingPolicy !== undefined || options.excludeExtraneousValues === true || options.direction === 'output';
    this.#keyExtras = hasKeyExtras ? new KeyExtrasFinder(transformationType, options) : undefined;
  }

  /** Stops an async transformation that has failed or aborted: the work still to come is skipped. */
  stop(): void {
    this.#stopped = true;
  }

  /**
   * Transforms a value: into its transformed value, which in an async transformation can be a `Pending` of it.
   *
   * @param targetType - The class to transform the value into, if any.
   */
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
    if (!isObject(value)) {
      const converts = !isMap && value != null && isStrictTarget(targetType, this.#toPlain);
      return converts ? convertValue(targetType, value) : value;
    }
    return this.#transformObjectValue(value, targetType, isMap, omittedKey);
  }

  /**
   * Transforms an object that is no array and no `Set`: the entries of a `Map`, a date or a URL, another built-in
   * value, or an object that becomes a new instance of a class or a plain object.
   */
  #transformObjectValue(value: AnyObject, targetType: Target, isMap: boolean, omittedKey: string | undefined): unknown {
    if (isMap) return this.#transformObject(value, targetType, true, omittedKey);
    const dateOrURL = copyDateOrURL(value, targetType, this.#toPlain);
    if (dateOrURL !== undefined) {
      const cls = this.#toPlain ? undefined : classOf(dateOrURL);
      const isState = cls !== undefined && hasOwnState(dateOrURL) && hasOwnState(value);
      return isState ? this.#copyOwnState(value, dateOrURL, cls, omittedKey) : dateOrURL;
    }
    const copy = copyBuiltInValue(value);
    if (copy !== undefined) return copy;
    // Any other object given to a strict target is no string, number, boolean, date or URL: it is transformed as a
    // value without a target, which makes an object without a class of a plain object, for the validation to reject.
    return this.#transformObject(value, isStrictTarget(targetType) ? undefined : targetType, false, omittedKey);
  }

  /**
   * Gives the copy of an instance of a subclass of `Date` or `URL` the own properties of the instance, transformed as
   * those of any other instance are.
   */
  #copyOwnState(value: AnyObject, copy: object, cls: AnyClass, omittedKey: string | undefined): unknown {
    this.#enter(value, true);
    try {
      const walk = newWalk(value, copy, this.#viewOf(cls));
      this.#transformKeys(walk, getStateKeys(cls, walk, this.#options), omittedKey);
      return finishWalk(walk);
    } finally {
      this.#leave(value, true);
    }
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
      return this.#transformEntries(value, undefined, newCollection(this.#options, cls, value) as typeof value);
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

  /** What the decorators of a class say in this transformation. */
  #viewOf(cls: AnyClass): ClassView {
    if (this.#lastView?.target !== cls) {
      this.#lastView = getClassMetadata(cls).view(this.#transformationType, this.#options);
    }
    return this.#lastView;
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
    const copyClass = type === TransformationType.CLASS_TO_CLASS ? copyClassOf(collection) : undefined;
    const cls =
      copyClass ?? (type === TransformationType.PLAIN_TO_CLASS && isCollectionClass(arrayType) ? arrayType : undefined);
    const newValue =
      cls === undefined ? [] : (newCollection(this.#options, cls, collection) as unknown[] | Set<unknown>);
    // The first element that an async transformation waits for, and those after it, which keep their order.
    const waiting: unknown[] = [];
    this.#enter(value, isInstance);
    try {
      forEachElement(value, element => {
        // instanceToInstance keeps a circular reference as it is; the other transformations leave it out.
        const circular = this.#isCircular(element);
        if (circular && this.#transformationType !== TransformationType.CLASS_TO_CLASS) return;
        const item = circular ? element : this.#transformItem(element, targetType, newValue);
        if (this.#async && (waiting.length > 0 || item instanceof Pending)) waiting.push(item);
        else addTo(newValue, item);
      });
      const filled = waiting.length > 0 ? addOnceSettled(newValue, waiting) : newValue;
      // instanceToInstance then gives the copy of an instance of a subclass its other own properties.
      return isCollectionSubclass(copyClass)
        ? this.#transformOwnProperties(value, newValue, copyClass, filled)
        : filled;
    } finally {
      this.#leave(value, isInstance);
    }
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

  /**
   * Transforms an object: the entries of a `Map`, or the properties of an object into a new instance of its class, or
   * into a plain object.
   */
  #transformObject(value: AnyObject, targetType: Target, isMap: boolean, omittedKey: string | undefined): unknown {
    this.#enter(value, true);
    try {
      if (isMap) return this.#transformEntries(value, targetType);
      const cls = objectClassOf(value, targetType);
      const makesInstance = !this.#toPlain && cls !== undefined && cls !== Object;
      const newValue = makesInstance ? newInstance(this.#options, cls, value) : {};
      const view = cls === undefined ? undefined : this.#viewOf(cls);
      return this.#transformProperties(newWalk(value, newValue, view, newValue instanceof Map), omittedKey);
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
    const source = value as AnyObject;
    const map = value instanceof Map ? (value as Map<unknown, unknown>) : undefined;
    const copyClass = type === TransformationType.CLASS_TO_CLASS && map !== undefined ? copyClassOf(map) : undefined;
    const copy = copyClass && (newCollection(this.#options, copyClass, value) as Map<unknown, unknown>);
    const newValue = this.#toPlain ? {} : (newMap ?? copy ?? new Map<unknown, unknown>());
    const entries = newValue instanceof Map;
    const walk = newWalk(value, newValue, undefined, entries);
    for (const key of map === undefined ? Object.keys(value) : [...map.keys()]) {
      // A key named __proto__ would set the prototype of the new object: only a Map keeps such an entry.
      if (key === '__proto__' && !entries) continue;
      const item = map === undefined ? source[key as string] : map.get(key);
      if (!this.#isCircular(item)) this.#write(walk, key, this.#transformItem(item, targetType, newValue));
      // instanceToInstance keeps a circular reference as it is; the other transformations leave it out.
      else if (type === TransformationType.CLASS_TO_CLASS) put(walk, key, item);
    }
    const filled = finishWalk(walk);
    // instanceToInstance then gives the copy of an instance of a subclass its other own properties.
    return isCollectionSubclass(copyClass) ? this.#transformOwnProperties(value, newValue, copyClass, filled) : filled;
  }

  /**
   * Transforms the properties of an object that the decorators of its class choose into a new object: a new instance
   * of the class, the copy of an instance of a subclass of `Array`, `Set` or `Map`, or a plain object.
   *
   * @param omittedKey - The discriminator property to leave out of a new instance.
   */
  #transformProperties(walk: Walk, omittedKey?: string): unknown {
    const { newValue, view } = walk;
    // The keys of plain data, whose class is Object, keep their names.
    const extras =
      view === undefined || view.target === Object ? undefined : this.#keyExtras?.find(view, newValue as AnyObject);
    const keys = getPropertyKeys(walk, this.#transformationType, this.#options, extras);
    this.#transformKeys(walk, keys, omittedKey);
    if (view?.hasPaths) this.#transformPaths(walk, view, keys);
    return finishWalk(walk);
  }

  /** Transforms the properties of an object that have a name in plain objects: each with that name. */
  #transformKeys(walk: Walk, keys: ReadonlyMap<string, PlainPath>, omittedKey: string | undefined): void {
    const { value } = walk;
    const toClass = this.#transformationType === TransformationType.PLAIN_TO_CLASS;
    for (const [property, name] of keys) {
      if (typeof name !== 'string') continue;
      const key = toClass ? name : property;
      const newKey = this.#toPlain ? name : property;
      if (key === omittedKey || !takesKey(walk, newKey, this.#toPlain)) continue;
      // Read the property once: a getter runs once.
      this.#transformProperty(walk, property, newKey, value[key]);
    }
  }

  /**
   * Transforms the own properties of an instance of a subclass of `Array`, `Set` or `Map` into its copy, as those of an
   * instance of any other class: with the decorators of the subclass.
   *
   * @param filled - The copy, or in an async transformation a `Pending` of it until its elements or entries have
   * resolved: the properties are read and transformed at once, as every other value is, and written after them.
   */
  #transformOwnProperties(value: object, copy: object, cls: AnyClass, filled: unknown): unknown {
    const after = filled instanceof Pending ? filled.promise : undefined;
    const walk = newWalk(value, copy, this.#viewOf(cls));
    return this.#transformProperties(after === undefined ? walk : { ...walk, writes: [after], after });
  }

  /**
   * Transforms the properties at a path: read from the nested plain objects of the value, or written into new ones
   * after the other properties.
   */
  #transformPaths(walk: Walk, { target }: ClassView, keys: ReadonlyMap<string, PlainPath>): void {
    const { value, newValue } = walk;
    const writer = this.#toPlain ? new PathWriter(newValue as AnyObject, target, keys) : undefined;
    for (const [property, path] of keys) {
      if (typeof path === 'string') continue;
      if (writer === undefined) {
        const found = readPath(value, path);
        const isTaken = found.found && takesKey(walk, property, false);
        if (isTaken) this.#transformProperty(walk, property, property, found.value);
        continue;
      }
      const finalValue = this.#propertyValue(walk, property, value[property]);
      if (finalValue !== SKIPPED) writeAtPath(walk, writer, property, path, finalValue, this.#exposeUnsetFields);
    }
  }

  /** Transforms a property of an object, whose value is `rawValue`, and sets the result on the new object. */
  #transformProperty(walk: Walk, property: string, newKey: string, rawValue: unknown): void {
    const finalValue = this.#propertyValue(walk, property, rawValue);
    if (finalValue !== SKIPPED) this.#write(walk, newKey, finalValue);
  }

  /**
   * Sets the new value of a property, or of a `Map` entry, on the new object: an undefined value only with
   * `exposeUnsetFields`.
   */
  #write(walk: Walk, newKey: unknown, finalValue: unknown): void {
    // The sync transformations, which never wait for a value, write it at once.
    if (this.#async) writeProperty(walk, newKey, finalValue, this.#exposeUnsetFields);
    else if (finalValue !== undefined || this.#exposeUnsetFields) put(walk, newKey, finalValue);
  }

  /**
   * The new value of a property of an object, whose value is `rawValue`; or `SKIPPED` for a circular reference that the
   * transformation leaves out.
   */
  #propertyValue(walk: Walk, property: string, rawValue: unknown): unknown {
    const { value, view } = walk;
    // A method gives what it returns to a plain object. Transforming to a class never calls the functions of the
    // source (typestack/class-transformer#596): one that a property holds, such as a comparator, is its value.
    const subValue = typeof rawValue === 'function' && this.#toPlain ? (rawValue.call(value) as unknown) : rawValue;
    if (this.#isCircular(subValue)) {
      if (this.#transformationType !== TransformationType.CLASS_TO_CLASS) return SKIPPED;
      return applyCustomTransforms(this.#call, subValue, view, property, value);
    }
    return this.#toPlain
      ? this.#toPlainValue(walk, property, rawValue, subValue)
      : this.#toClassValue(walk, property, subValue);
  }

  /**
   * The value of a property transformed to a plain object: the custom transformations first, then the type. The
   * async transformations give the functions what a promise resolves to.
   */
  #toPlainValue(walk: Walk, propertyName: string, rawValue: unknown, subValue: unknown): unknown {
    if (this.#async && isPromise(rawValue)) {
      return this.#laterValue(rawValue, data => this.#toPlainValue(walk, propertyName, data, data));
    }
    const transformed = applyCustomTransforms(this.#call, rawValue, walk.view, propertyName, walk.value);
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
  #toClassValue(walk: Walk, propertyName: string, subValue: unknown): unknown {
    const { newValue, view } = walk;
    if (this.#async && isPromise(subValue)) {
      return this.#laterValue(
        subValue,
        data => this.#toClassValue(walk, propertyName, data),
        data => applyCustomTransforms(this.#call, data, view, propertyName, walk.value),
      );
    }
    // Without a value, exposeDefaultValues keeps the initializer of the new instance, which the custom
    // transformations then receive as they would receive a value.
    const typed =
      subValue === undefined &&
      this.#options.exposeDefaultValues &&
      view !== undefined &&
      view.target !== Object &&
      !walk.entries
        ? (newValue as AnyObject)[propertyName]
        : this.#typedValue(walk, propertyName, subValue);
    return typed instanceof Pending
      ? this.#later(typed.promise, data => applyCustomTransforms(this.#call, data, view, propertyName, walk.value))
      : applyCustomTransforms(this.#call, typed, view, propertyName, walk.value);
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
    const walk = newWalk(value, record, undefined);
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
