import { TransformationType } from '../constants/transformation-type.constant.js';
import type { AnyClass, AsyncTransformOptions, ClassTransformOptions } from '../interfaces/index.js';
import type { ClassView, PlainPath } from '../metadata/class-view.js';
import { type AnyObject, classOf, isObject, isPlainObject, toPropertyKey } from '../utils/index.js';
import {
  addOnceSettled,
  addTo,
  type AnyCollection,
  type AnyList,
  copyBuiltInValue,
  forEachElement,
  hasOwnState,
  isBufferSource,
  isBuiltInValue,
  isCollection,
  isCollectionClass,
  NodeBuffer,
  toBuffer,
} from './built-in-values.js';
import { ClassFinder } from './class-finder.js';
import { convertValue, copyDateOrURL, isConversionTarget, isStrictTarget } from './conversions.js';
import { applyCustomTransforms, callExposed, isExcluded, type TransformCall } from './custom-transforms.js';
import { callToJSON, ForeignValues } from './foreign-values.js';
import {
  checkInstanceSource,
  copyClassOf,
  isCollectionOf,
  isCollectionSubclass,
  namedClassOf,
  newCollection,
  newCopy,
  newInstance,
  ownClassOf,
  takesKey,
} from './instances.js';
import { KeyExtrasFinder } from './key-extras-finder.js';
import {
  finishWalk,
  isLeftOut,
  newWalk,
  NO_CLASS,
  put,
  SKIPPED,
  unlessSkipped,
  type Walk,
  withoutUnsetFields,
  writeAtPath,
  writeProperty,
  type WriteRules,
} from './object-writes.js';
import { PathWriter, readPath } from './path-writer.js';
import { Pending, quiet, settled } from './pending.js';
import { Position } from './position.js';
import { getPropertyKeys, getStateKeys } from './property-keys.js';
import { getElementType, getGivenType, getValueType, isRecordSource, NO_TYPE, type ValueType } from './value-types.js';

/**
 * Runs one transformation.
 */
export class TransformOperationExecutor {
  readonly #type: TransformationType;
  /** Whether the transformation makes instances of plain objects: `plainToInstance`. */
  readonly #toClass: boolean;
  /** Whether the transformation makes plain values: `instanceToPlain`. */
  readonly #toPlain: boolean;
  /** Whether the transformation copies instances: `instanceToInstance`. */
  readonly #isCopy: boolean;
  readonly #options: ClassTransformOptions;
  /** Where the transformation is. */
  readonly #position: Position;
  /** Finds the class of each object. */
  readonly #classes: ClassFinder;
  /** Decides what becomes of the values of other libraries. */
  readonly #foreign: ForeignValues;
  /** The value that the transformation was given. */
  readonly #given: unknown;
  /** What the class given with the value says of it. */
  readonly #givenType: ValueType;
  /**
   * The class that `plainToInstance` makes instances of, when they are objects: the value it is given, and the
   * elements of its arrays, must then be objects, null or undefined.
   */
  readonly #instanceClass: AnyClass | undefined;
  /** Whether the transformation waits for the promises it meets: the async functions. */
  readonly #async: boolean;
  /** What the functions of the decorators need from the transformation. */
  readonly #call: TransformCall;
  /** Set once an async transformation has failed or aborted: the work still to come is then skipped. */
  #stopped = false;
  /** The promises that the part of a sync transformation that is running has made. */
  #made: Promise<unknown>[] = [];
  /** The values that the new objects go without. */
  readonly #rules: WriteRules;
  /** Finds what else chooses the keys of the instances of classes, when an option turns it on. */
  readonly #keyExtras: KeyExtrasFinder | undefined;

  /**
   * @param type - The direction of the transformation.
   * @param options - The options of the transformation.
   * @param value - The value to transform.
   * @param cls - The class to transform the value into, if any.
   * @param isAsync - Whether the transformation waits for the promises it meets.
   */
  constructor(
    type: TransformationType,
    options: AsyncTransformOptions,
    value: unknown,
    cls: AnyClass | BigIntConstructor | undefined,
    isAsync: boolean,
  ) {
    this.#type = type;
    this.#toClass = type === TransformationType.PLAIN_TO_CLASS;
    this.#toPlain = type === TransformationType.CLASS_TO_PLAIN;
    this.#isCopy = type === TransformationType.CLASS_TO_CLASS;
    this.#options = options;
    this.#given = value;
    this.#givenType = getGivenType(cls);
    this.#instanceClass = this.#toClass && !isConversionTarget(cls) ? cls : undefined;
    this.#position = new Position(options, this.#toClass);
    this.#classes = new ClassFinder(type, options, this.#position);
    this.#foreign = new ForeignValues(type, options, this.#classes, value, cls);
    this.#async = isAsync;
    this.#call = {
      type,
      options,
      signal: isAsync ? options.signal : undefined,
      foreign: this.#foreign,
      later: isAsync ? this.#later.bind(this) : undefined,
    };
    this.#rules = {
      skipsFunctions: this.#toPlain,
      skipsNull: options.exposeNullFields === false,
      skipsUndefined: options.exposeUnsetFields === false,
    };
    const hasKeyExtras =
      options.namingPolicy !== undefined || options.excludeExtraneousValues === true || options.direction === 'output';
    this.#keyExtras = hasKeyExtras ? new KeyExtrasFinder(type, options) : undefined;
  }

  /** Stops an async transformation that has failed or aborted: the work still to come is skipped. */
  stop(): void {
    this.#stopped = true;
  }

  /**
   * Transforms the value: into its transformed value, which in an async transformation can be a `Pending` of it, or
   * `SKIPPED` when a `toJSON` leads back to it. A promise gives a promise of its transformed value, which an async
   * transformation waits for.
   */
  run(): unknown {
    try {
      return this.#runPart(() => this.#transformItem(this.#given, this.#givenType));
    } catch (error) {
      throw this.#position.locate(error);
    }
  }

  /**
   * Runs the transformation, or the part of it that waited for a promise. When it throws, nobody gets the promises that
   * it has made: a rejection of one of them is no unhandled one, since the promise that it comes from is the caller's.
   */
  #runPart(run: () => unknown): unknown {
    this.#made = [];
    try {
      return run();
    } catch (error) {
      for (const promise of this.#made) void quiet(promise);
      throw error;
    }
  }

  /**
   * Transforms a value that is no promise.
   *
   * @param place - What the place of the value says of it.
   */
  #transformValue(value: unknown, place: ValueType): unknown {
    const instanceClass = this.#position.isGiven ? this.#instanceClass : undefined;
    if (!isObject(value)) {
      if (instanceClass !== undefined) checkInstanceSource(value, instanceClass);
      const converted = this.#convert(value, place);
      // JSON has no bigint: a plain object holds its decimal text, which plainToInstance reads back.
      return this.#toPlain && typeof converted === 'bigint' ? String(converted) : converted;
    }
    if (this.#foreign.isKept(value)) return value;
    if (instanceClass !== undefined && isCollectionOf(value, instanceClass)) {
      // The entries or the elements of the new Map or Set are data.
      return value instanceof Set
        ? this.#transformArray(value, NO_TYPE, instanceClass, true)
        : this.#transformEntries(value, NO_TYPE, instanceClass);
    }
    if (place.isRecord) {
      // A value that is no record is transformed as one without a type, for the validation to reject.
      if (!isRecordSource(value)) return this.#transformValue(value, NO_TYPE);
      return this.#transformRecord(value, getElementType(place));
    }
    // A Map given with a class holds the properties of an instance, of which it has none.
    const isProperties = value instanceof Map && this.#position.isRoot && place.type !== undefined;
    if (!isCollection(value) || isProperties) return this.#transformObject(value, place);
    return this.#foreign.isJsonCollection(value, place)
      ? this.#transformJson(value)
      : this.#transformCollection(value, place);
  }

  /** Converts a value that is no object to the class of its place, when that class makes instances of such values. */
  #convert(value: unknown, place: ValueType): unknown {
    if (value == null || place === NO_TYPE || place.isMap || place.isRecord) return value;
    const type = place.typeOf === undefined ? place.type : place.typeOf(value);
    if (NodeBuffer !== undefined && type === NodeBuffer) return toBuffer(value, NodeBuffer);
    return isStrictTarget(type, this.#toPlain) ? this.#complete(convertValue(type, value)) : value;
  }

  /** Transforms an array, a `Set` or a `Map`. */
  #transformCollection(value: AnyCollection, place: ValueType): unknown {
    if (value instanceof Map) return this.#transformEntries(value, getElementType(place));
    const { type, collection, isMap } = place;
    // Before the elements: an array of bytes becomes one Buffer, not an array of Buffers.
    if (NodeBuffer !== undefined && type === NodeBuffer && !isMap && isBufferSource(value, collection)) {
      return toBuffer(value, NodeBuffer);
    }
    return this.#transformArray(value, getElementType(place), collection);
  }

  /**
   * Transforms an object that is no array, no `Set` and no `Map`: the entries of a `Map` that it holds, a date or a
   * URL, another built-in value, a value of another library, or an object that becomes a new instance of a class or a
   * plain object.
   */
  #transformObject(value: AnyObject, place: ValueType): unknown {
    const { isMap, typeOf } = place;
    const type = isMap || typeOf === undefined ? place.type : typeOf(value);
    // A plain object is data: no date, no URL, no other built-in value, and no value of another library.
    const isPlain = isPlainObject(value);
    if (!isMap) {
      if (NodeBuffer !== undefined && type === NodeBuffer) return toBuffer(value, NodeBuffer);
      const dateOrURL = isPlain ? undefined : copyDateOrURL(value, type, this.#toPlain);
      if (dateOrURL !== undefined) return this.#copyOwnState(value, dateOrURL, place);
      if (!isPlain && isBuiltInValue(value)) return copyBuiltInValue(value, this.#toPlain);
    }
    const own = isPlain ? undefined : ownClassOf(value);
    const named = namedClassOf(type, this.#toClass);
    switch (isPlain ? 'walk' : this.#foreign.treatmentOf(value, own, type, place, this.#position.isGiven)) {
      case 'keep':
        return value;
      case 'copy': {
        const copy = newCopy(this.#options, own, value);
        return copy === undefined ? value : this.#transformOwn(value, place, own, named, copy);
      }
      case 'json':
        return this.#transformJson(value);
      case 'list':
        return this.#transformArray([...(value as unknown as Iterable<unknown>)], getElementType(place), undefined);
      case 'walk':
        return isMap
          ? this.#transformEntries(value, getElementType(place))
          : this.#transformOwn(value, place, own, named);
    }
  }

  /** Transforms what the `toJSON` of a value of another library returns, or what its promise resolves to. */
  #transformJson(value: object): unknown {
    const transform = (json: unknown): unknown => {
      if (json === value) {
        return isCollection(value)
          ? this.#transformCollection(value, NO_TYPE)
          : this.#transformOwn(value as AnyObject, NO_TYPE, ownClassOf(value));
      }
      return this.#position.isWalking(json) ? SKIPPED : this.#transformValue(json, NO_TYPE);
    };
    this.#position.enter(value, true);
    const json = callToJSON(value);
    const result = this.#foreign.isAwaited(json) ? this.#later(json, transform) : transform(json);
    this.#position.leave(value, true);
    return result;
  }

  /**
   * Gives the copy of an instance of a subclass of `Date` or `URL` the own properties of the instance, transformed as
   * those of any other instance are.
   */
  #copyOwnState(value: AnyObject, copy: object, place: ValueType): unknown {
    const cls = this.#toPlain || !hasOwnState(copy) || !hasOwnState(value) ? undefined : classOf(copy);
    if (cls === undefined) return this.#complete(copy);
    this.#position.enter(value, true);
    const walk = newWalk(value, copy, this.#classes.ofCopy(cls, place), this.#rules);
    this.#transformKeys(walk, getStateKeys(cls, walk, this.#options));
    this.#position.leave(value, true);
    return this.#complete(finishWalk(walk));
  }

  /**
   * An instance that the transformation made, once it has all its values: with `exposeUnsetFields: false`, without the
   * class fields that nothing has set.
   *
   * @param made - The instance, or in an async transformation a `Pending` of it.
   */
  #complete(made: unknown): unknown {
    if (!this.#rules.skipsUndefined) return made;
    return made instanceof Pending ? new Pending(made.promise.then(withoutUnsetFields)) : withoutUnsetFields(made);
  }

  /**
   * Calls `then` with the value of a promise once it resolves, where the promise was in the transformation: the sync
   * transformations leave promises as promises, of the result; the async ones wait for it, as a `Pending` value.
   */
  #later(value: PromiseLike<unknown> | Pending, then: (data: unknown) => unknown): unknown {
    const here = this.#position.keep();
    const promise = Promise.resolve(settled(value)).then(
      data => {
        if (this.#stopped) return undefined;
        const result = here(() => this.#runPart(() => settled(then(data))));
        return this.#async ? result : unlessSkipped(result);
      },
      (error: unknown) => {
        // What a transformed value waits for has given its error the position where it was thrown.
        if (value instanceof Pending) throw error;
        return here(() => {
          throw error;
        });
      },
    );
    if (this.#async) return new Pending(promise);
    this.#made.push(promise);
    return promise;
  }

  /**
   * Transforms the elements of an array or a `Set` into a new collection, made as `newCollection` makes it: an array,
   * or a collection of the class that `collection` gives, transforming to a class, or of the class of the value,
   * copying it.
   *
   * @param place - What the place says of each element.
   * @param isInstance - Whether the collection is the instance that `plainToInstance` makes, whose elements are data.
   */
  #transformArray(value: AnyList, place: ValueType, collection: ValueType['collection'], isInstance = false): unknown {
    this.#position.enter(value, isInstance);
    // Only Array, Set and their subclasses make collections.
    const copyClass = this.#isCopy ? copyClassOf(value) : undefined;
    const cls = copyClass ?? (this.#toClass && isCollectionClass(collection) ? collection : undefined);
    const newValue = cls === undefined ? [] : (newCollection(this.#options, cls, value) as unknown[] | Set<unknown>);
    // The first element that an async transformation waits for, and those after it, which keep their order.
    const waiting: unknown[] = [];
    forEachElement(value, (element, index) => {
      this.#position.moveTo(index);
      const item = this.#transformItem(element, place);
      if (item === SKIPPED) return;
      if (this.#async && (waiting.length > 0 || item instanceof Pending)) waiting.push(item);
      else addTo(newValue, item);
    });
    const filled = waiting.length > 0 ? addOnceSettled(newValue, waiting) : newValue;
    const result = isCollectionSubclass(cls) ? this.#completeCollection(value, newValue, cls, filled) : filled;
    this.#position.leave(value, isInstance);
    return result;
  }

  /**
   * Transforms the value given to the transformation, an element of an array or a `Set`, or a value of a `Map` or a
   * record, once it resolves for a promise. `instanceToInstance` keeps a circular reference as it is; the other
   * transformations leave it out, which `SKIPPED` says.
   */
  #transformItem(item: unknown, place: ValueType): unknown {
    if (this.#position.isWalking(item)) return this.#isCopy ? item : SKIPPED;
    if (this.#foreign.isAwaited(item)) return this.#later(item, data => this.#transformItem(data, place));
    return this.#transformValue(item, place);
  }

  /**
   * Transforms the entries of a `Map`, or of a plain object that holds them, into a `Map`, or into a plain object when
   * transforming to a plain object. The keys are data, which the decorators of the class of the values never apply to.
   * A `Map` that `instanceToInstance` copies keeps its class, made as `newCollection` makes it.
   *
   * @param place - What the place says of each value.
   * @param mapClass - The class of the new `Map`, when the class of the value does not give it.
   */
  #transformEntries(value: object, place: ValueType, mapClass?: AnyClass): unknown {
    // The values of a Map given to instanceToInstance are given to it, as the elements of an array are.
    const isGiven = this.#isCopy && this.#position.isGiven;
    this.#position.enter(value, !isGiven);
    const map = value instanceof Map ? (value as Map<unknown, unknown>) : undefined;
    const copyClass = this.#isCopy && map !== undefined ? copyClassOf(map) : undefined;
    const cls = mapClass ?? copyClass;
    const newValue = this.#toPlain ? {} : newCollection(this.#options, cls ?? Map, value);
    const walk = newWalk(value, newValue, NO_CLASS, this.#rules, !this.#toPlain);
    for (const key of map === undefined ? Object.keys(value) : [...map.keys()]) {
      const newKey = this.#toPlain ? toPropertyKey(key) : key;
      // A key named __proto__ would set the prototype of the new object: only a Map keeps such an entry.
      if (newKey === '__proto__' && this.#toPlain) continue;
      // A list is the keys of a path: one that is a key is put in a list of its own.
      this.#position.moveTo(Array.isArray(newKey) ? [newKey] : newKey);
      const item = map === undefined ? (value as AnyObject)[key as string] : map.get(key);
      this.#write(walk, newKey, this.#transformItem(item, place));
    }
    const filled = finishWalk(walk);
    const result = isCollectionSubclass(cls) ? this.#completeCollection(value, newValue, cls, filled) : filled;
    this.#position.leave(value, !isGiven);
    return result;
  }

  /**
   * Transforms a record into a new plain object with its keys. Its values are data, which the options that leave out
   * null and undefined values do not concern.
   *
   * @param place - What the place says of each value.
   */
  #transformRecord(value: AnyObject, place: ValueType): unknown {
    this.#position.enter(value, true);
    const walk = newWalk(value, {}, NO_CLASS, { ...this.#rules, skipsNull: false, skipsUndefined: false });
    for (const key of Object.keys(value)) {
      // A key named __proto__ would set the prototype of an object: it is left out, as in objects without a class.
      if (key === '__proto__') continue;
      this.#position.moveTo(key);
      this.#write(walk, key, this.#transformItem(value[key], place));
    }
    this.#position.leave(value, true);
    return finishWalk(walk);
  }

  /**
   * Transforms the properties of an object: into a new instance of the class that applies to it, or into a plain
   * object.
   *
   * @param place - What its place says of it.
   * @param own - The class that it is an instance of, if any.
   * @param named - The class that its place names, if any.
   * @param made - The new instance, when there is one already.
   */
  #transformOwn(value: AnyObject, place: ValueType, own?: AnyClass, named?: AnyClass, made?: AnyObject): unknown {
    this.#position.enter(value, true);
    const found = this.#classes.find(value, own, named, place);
    const cls = this.#toPlain ? undefined : found.view?.target;
    const newValue = made ?? (cls === undefined ? {} : newInstance(this.#options, cls, value));
    const result = this.#transformProperties(newWalk(value, newValue, found, this.#rules, newValue instanceof Map));
    this.#position.leave(value, true);
    return cls === undefined ? result : this.#complete(result);
  }

  /**
   * Transforms the properties of an object that the decorators of its class choose into a new object: a new instance
   * of the class, the copy of an instance of a subclass of `Array`, `Set` or `Map`, or a plain object.
   */
  #transformProperties(walk: Walk): unknown {
    const keys = getPropertyKeys(walk, this.#type, this.#options, this.#keyExtras, this.#foreign);
    this.#transformKeys(walk, keys);
    if (walk.view?.hasPaths) this.#transformPaths(walk, walk.view, keys);
    return finishWalk(walk);
  }

  /** Transforms the properties of an object that have a name in plain objects: each with that name. */
  #transformKeys(walk: Walk, keys: ReadonlyMap<string, PlainPath>): void {
    const { value, omittedKey, sent } = walk;
    for (const [property, name] of keys) {
      if (typeof name !== 'string') continue;
      const key = this.#toClass ? name : property;
      const newKey = this.#toPlain ? name : property;
      if (key === omittedKey || !takesKey(walk, newKey, this.#toPlain)) continue;
      this.#position.moveTo(key);
      // Read the property once: a getter runs once.
      this.#transformProperty(walk, property, newKey, sent?.has(property) ? sent.get(property) : value[key]);
    }
  }

  /**
   * Completes a new instance of a subclass of `Array`, `Set` or `Map` that has its elements or entries. In
   * `instanceToInstance` it gets the other own properties of the instance that it copies, transformed as those of an
   * instance of any other class are: with the decorators of the subclass.
   *
   * @param filled - The new instance, or in an async transformation a `Pending` of it until its elements or entries have
   * resolved: the properties are read and transformed at once, as every other value is, and written after them.
   */
  #completeCollection(value: object, newValue: object, cls: AnyClass, filled: unknown): unknown {
    if (!this.#isCopy) return this.#complete(filled);
    const after = filled instanceof Pending ? filled.promise : undefined;
    const walk = newWalk(value, newValue, this.#classes.ofCopy(cls, NO_TYPE), this.#rules, false, after);
    return this.#complete(this.#transformProperties(walk));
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
      this.#position.moveTo(path);
      if (writer === undefined) {
        if (takesKey(walk, property, false))
          this.#write(walk, property, this.#valueAtPath(walk, property, value, path));
        continue;
      }
      writeAtPath(walk, writer, property, path, this.#propertyValue(walk, property, value[property]));
    }
  }

  /**
   * The new value of a property whose value is at a path of an object. An async transformation waits for the promises
   * on the way.
   */
  #valueAtPath(walk: Walk, property: string, object: AnyObject, path: readonly string[]): unknown {
    const isAwaited = (value: unknown): value is PromiseLike<unknown> => this.#async && this.#foreign.isAwaited(value);
    const { value, rest } = readPath(object, path, isAwaited);
    if (rest.length === 0) return this.#propertyValue(walk, property, value);
    return this.#later(value as PromiseLike<unknown>, data =>
      this.#valueAtPath(walk, property, isPlainObject(data) ? data : {}, rest),
    );
  }

  /** Transforms a property of an object, whose value is `rawValue`, and sets the result on the new object. */
  #transformProperty(walk: Walk, property: string, newKey: string, rawValue: unknown): void {
    this.#write(walk, newKey, this.#propertyValue(walk, property, rawValue));
  }

  /**
   * Sets the new value of a property, or of an entry of a `Map` or a record, on the new object, unless it goes without
   * it.
   */
  #write(walk: Walk, newKey: unknown, finalValue: unknown): void {
    if (isLeftOut(finalValue, walk.rules)) return;
    // The sync transformations, which never wait for a value, write it at once.
    if (this.#async) writeProperty(walk, newKey, finalValue);
    else put(walk, newKey, finalValue);
  }

  /**
   * The new value of a property of an object, whose value is `rawValue`; or `SKIPPED` for one that a condition of
   * `@Exclude` or the circular check leaves out.
   */
  #propertyValue(walk: Walk, property: string, rawValue: unknown): unknown {
    return this.#toPlain ? this.#toPlainValue(walk, property, rawValue) : this.#toClassValue(walk, property, rawValue);
  }

  /**
   * The value of a property transformed to a plain object: the conditions first, then the custom transformations, then
   * the type. The async transformations give the functions what a promise resolves to.
   */
  #toPlainValue(walk: Walk, property: string, value: unknown): unknown {
    if (this.#position.isWalking(value)) return SKIPPED;
    if (this.#async && this.#foreign.isAwaited(value)) {
      return this.#later(value, data => this.#toPlainValue(walk, property, data));
    }
    if (isExcluded(this.#call, value, walk.view, property, walk.value)) return SKIPPED;
    const transformed = applyCustomTransforms(this.#call, value, walk.view, property, walk.value);
    // The entries of a Map that a function makes a plain object of are still its entries.
    const isMap = value instanceof Map;
    return transformed instanceof Pending
      ? this.#later(transformed, data => this.#typedValue(walk, property, callExposed(walk, property, data), isMap))
      : this.#typedValue(walk, property, callExposed(walk, property, transformed), isMap);
  }

  /**
   * The value of a property transformed to a class: the conditions first, then the type, then the custom
   * transformations. The async transformations transform what a promise resolves to.
   */
  #toClassValue(walk: Walk, property: string, value: unknown): unknown {
    if (this.#async && this.#foreign.isAwaited(value)) {
      return this.#later(value, data => this.#toClassValue(walk, property, data));
    }
    if (isExcluded(this.#call, value, walk.view, property, walk.value)) return SKIPPED;
    if (value === undefined && this.#toClass && walk.view !== undefined && !walk.entries) {
      return this.#defaultValue(walk, property);
    }
    const typed = this.#typedValue(walk, property, value, false);
    if (typed === SKIPPED) return SKIPPED;
    return typed instanceof Pending
      ? this.#later(typed, data => applyCustomTransforms(this.#call, data, walk.view, property, walk.value))
      : applyCustomTransforms(this.#call, typed, walk.view, property, walk.value);
  }

  /**
   * The value of a property of a new instance that the plain object does not hold: what the custom transformations make
   * of the one that the instance has, its default. `SKIPPED` when they leave it as it is: the instance keeps it, and no
   * setter receives it. Without custom transformations nothing reads it: its getter may need a value set before.
   */
  #defaultValue({ newValue, view, value: object }: Walk, property: string): unknown {
    const isThere = property in newValue;
    if (view?.transforms.has(property) !== true) return isThere ? SKIPPED : undefined;
    const value = (newValue as AnyObject)[property];
    const transformed = applyCustomTransforms(this.#call, value, view, property, object);
    return transformed === value && isThere ? SKIPPED : transformed;
  }

  /**
   * Transforms the value of a property as its place says. A promise is transformed once it resolves, so that the type
   * applies to its value: the subtype its discriminator names, a conversion, a `Map`.
   *
   * @param isMap - Whether the property holds the entries of a `Map`, whatever the value is.
   */
  #typedValue(walk: Walk, property: string, value: unknown, isMap: boolean): unknown {
    if (this.#position.isWalking(value)) return this.#isCopy ? value : SKIPPED;
    if (this.#foreign.isAwaited(value)) {
      return this.#later(value, data => this.#typedValue(walk, property, data, isMap));
    }
    return this.#transformValue(value, getValueType(this.#type, this.#options, walk, property, value, isMap));
  }
}
