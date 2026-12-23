import { TransformationType } from '../constants/transformation-type.constant.js';
import type { AnyClass, ClassTransformOptions } from '../interfaces/index.js';
import type { PlainPath } from '../metadata/class-view.js';
import { getSubtypes } from '../metadata/subtypes.js';
import { type AnyObject, classOf, isObject, isOrExtends, isPlainObject, isPromise } from '../utils/index.js';
import { type AnyCollection, isBuiltInValue, isCollection, isDateOrURL } from './built-in-values.js';
import { type ClassFinder, findInChain } from './class-finder.js';
import { isConversionTarget } from './conversions.js';
import { isCollectionSubclass, namedClassOf } from './instances.js';
import type { Walk } from './object-writes.js';
import { quiet } from './pending.js';
import type { ValueType } from './value-types.js';

/**
 * What a transformation does with an object that is no plain object, no collection and no built-in value: walks its
 * properties, keeps it as it is, copies it when a copy does not break it, transforms its items as those of an array, or
 * transforms what its `toJSON` returns.
 */
export type Treatment = 'walk' | 'keep' | 'copy' | 'list' | 'json';

/** The objects whose `toJSON` is running: it may call `instanceToPlain` with the object, which then walks it. */
const running = new Set<object>();

/** Calls the `toJSON` of an object, as `JSON.stringify` does but without the key. */
export function callToJSON(value: object): unknown {
  running.add(value);
  try {
    return (value as { toJSON: () => unknown }).toJSON();
  } finally {
    running.delete(value);
  }
}

/** Tells an object with a `toJSON` method. In the data of a client, `toJSON` is a key like any other. */
function hasToJSON(value: object): boolean {
  return typeof (value as { toJSON?: unknown }).toJSON === 'function';
}

/** A property of what a `toJSON` returned, undefined when JSON has none: a text, null and a promise have none. */
function readJson(json: unknown, property: string): unknown {
  if (!isObject(json) || isPromise(json)) return undefined;
  return Object.prototype.propertyIsEnumerable.call(json, property) ? json[property] : undefined;
}

/**
 * Tells an object, not a plain one, that gives its items to `for...of`, such as the collection of an object-relational
 * mapper. The keys of a client make no such object: one whose prototype they set to an array is none.
 */
function isIterable(value: object): value is Iterable<unknown> {
  if (value instanceof Array) return false;
  return typeof (value as { [Symbol.iterator]?: unknown })[Symbol.iterator] === 'function';
}

/** What an object holds: the values of its properties, and the items of a `Set` or a `Map`. */
function contentsOf(holder: object): unknown[] {
  const properties: unknown[] = Object.values(holder);
  const isKeyed = holder instanceof Set || holder instanceof Map;
  return isKeyed ? [...(holder as ReadonlySet<unknown>).values(), ...properties] : properties;
}

/**
 * The classes of the values given to a transformation: of the value, and of what the arrays, Sets and Maps in it hold.
 */
function givenClassesOf(given: unknown): Set<AnyClass> {
  const classes = new Set<AnyClass>();
  const seen = new Set([given]);
  // The iteration of a Set goes on with what is added meanwhile.
  for (const value of seen) {
    if (isCollection(value)) for (const item of value.values()) seen.add(item);
    else if (isObject(value)) {
      const cls = classOf(value);
      if (cls !== undefined) classes.add(cls);
    }
  }
  return classes;
}

/**
 * Decides, for one transformation, what becomes of the values that belong to other libraries: those of classes without
 * decorators, of which this library does not know what their properties mean.
 */
export class ForeignValues {
  readonly #type: TransformationType;
  readonly #classes: ClassFinder;
  /** The `keepInstancesOf` option. */
  readonly #kept: readonly AnyClass[];
  /** The value given to the transformation. */
  readonly #given: unknown;
  /** The class given to `plainToInstance`. */
  readonly #givenClass: AnyClass | BigIntConstructor | undefined;
  /** The classes of the values given to `instanceToInstance`, found when the first value of another library is met. */
  #givenClasses: Set<AnyClass> | undefined;
  /** The objects that a search for something to transform has read, each with whether it holds any. */
  #answers: Map<object, boolean> | undefined;

  constructor(
    type: TransformationType,
    { keepInstancesOf = [] }: ClassTransformOptions,
    classes: ClassFinder,
    given: unknown,
    givenClass: AnyClass | BigIntConstructor | undefined,
  ) {
    this.#type = type;
    this.#classes = classes;
    this.#kept = keepInstancesOf;
    this.#given = given;
    this.#givenClass = givenClass;
  }

  /** Tells the instances that the `keepInstancesOf` option keeps as they are, at every place. */
  isKept(value: object): boolean {
    return this.#kept.length > 0 && this.#kept.some(cls => value instanceof cls);
  }

  /** Tells a promise that the transformation reads: one that no option keeps as it is. */
  isAwaited(value: unknown): value is PromiseLike<unknown> {
    return isPromise(value) && !this.isKept(value);
  }

  /**
   * Tells an array, a `Set` or a `Map` that `instanceToPlain` writes as its `toJSON` says: an instance of a subclass of
   * another library, at a place that names no class for its elements.
   */
  isJsonCollection(value: AnyCollection, { type, typeOf, discriminator }: ValueType): boolean {
    if (this.#type !== TransformationType.CLASS_TO_PLAIN || !hasToJSON(value) || running.has(value)) return false;
    const cls = classOf(value);
    const isNamed = type !== undefined || typeOf !== undefined || discriminator !== undefined;
    return !isNamed && isCollectionSubclass(cls) && !this.#classes.isDecorated(cls);
  }

  /**
   * Finds what to do with an object.
   *
   * @param value - The object, which is no plain object, no collection and no built-in value.
   * @param own - The class that it is an instance of, if any.
   * @param type - The class that its place gives, if any.
   * @param place - What its place says of it.
   * @param isGiven - Whether it was given to the transformation, by itself or in an array.
   */
  treatmentOf(
    value: AnyObject,
    own: AnyClass | undefined,
    type: ValueType['type'],
    { discriminator, isMap }: ValueType,
    isGiven: boolean,
  ): Treatment {
    if (own !== undefined && this.#classes.isDecorated(own)) return 'walk';
    const toClass = this.#type === TransformationType.PLAIN_TO_CLASS;
    // An object without a class is data, as a plain one is, but for one that gives its items.
    const isData = own === undefined && !isIterable(value);
    if (toClass && (isData || isGiven)) return 'walk';

    const named = namedClassOf(type, toClass);
    const isListed = own !== undefined && discriminator !== undefined && this.#isListed(own, discriminator);
    const isNamed = own !== undefined && named !== undefined && isOrExtends(own, named);
    // Whether its place names a class, and another one than its own.
    const isOther = discriminator === undefined ? named !== undefined && !isNamed : !isListed;
    // A class that converts values, such as Date, names those of a list, and says nothing of any other object.
    const isOfConverted = discriminator === undefined && isConversionTarget(type);
    const isList = (isOther || isOfConverted) && isIterable(value);
    if (this.#type === TransformationType.CLASS_TO_PLAIN) {
      if (isList) return 'list';
      if (discriminator !== undefined || !hasToJSON(value) || running.has(value)) return 'walk';
      return isOther && named !== undefined && this.#classes.isDecorated(named) ? 'walk' : 'json';
    }
    if (toClass) {
      if (isList) return 'list';
      return isOther || own === this.#givenClass || this.#holdsDecorated(value) ? 'walk' : 'keep';
    }
    if (isGiven && own !== undefined) this.#classesGiven().add(own);
    if (isList) return 'keep';
    const isAskedFor = isData || named !== undefined || discriminator !== undefined;
    if (!isAskedFor && !this.#isClassGiven(own) && !this.#holdsDecorated(value)) return 'keep';
    const isOfOwnClass = own !== undefined && (named === undefined || isNamed || isListed);
    return isOfOwnClass && !isMap ? 'copy' : 'walk';
  }

  /**
   * Takes from the `toJSON` of a model its own properties that no decorator exposes, where its place names a class with
   * decorators, which knows nothing of them, or where `plainToInstance` makes an instance of any other class from it.
   * Those that the `toJSON` leaves out stay out, such as those where the document of a database keeps its data; the
   * others get the values that it gives them. The `toJSON` is called only when there are such properties.
   *
   * @param walk - The walk of the model, which gets these values.
   * @param keys - The properties to transform, each with its place in plain objects, from which it removes some.
   */
  readUnexposed(walk: Walk, keys: Map<string, PlainPath>): void {
    const { value, view } = walk;
    if (view === undefined || isPlainObject(value) || !hasToJSON(value) || running.has(value)) return;
    const own = classOf(value);
    const toClass = this.#type === TransformationType.PLAIN_TO_CLASS;
    const isOther = toClass ? own !== view.target : this.#classes.isDecorated(view.target);
    if (!isOther || (own !== undefined && this.#classes.isDecorated(own))) return;
    // Each with its key in the model, which plainToInstance reads as a plain object.
    const unexposed = new Map<string, string>();
    for (const [property, name] of keys) {
      const key = toClass ? name : property;
      if (!view.exposed.has(property) && typeof key === 'string' && Object.hasOwn(value, key))
        unexposed.set(property, key);
    }
    if (unexposed.size === 0) return;
    const json = callToJSON(value);
    // Nobody gets this promise: its rejection is no unhandled one.
    if (isPromise(json)) void quiet(Promise.resolve(json));
    walk.sent = new Map([...unexposed].map(([property, key]) => [property, readJson(json, key)]));
    for (const [property, sent] of walk.sent) if (sent === undefined) keys.delete(property);
  }

  #isListed(cls: AnyClass, discriminator: NonNullable<ValueType['discriminator']>): boolean {
    const { names } = getSubtypes(discriminator.options.discriminator, discriminator);
    return findInChain(cls, current => names.has(current)) !== undefined;
  }

  #classesGiven(): Set<AnyClass> {
    return (this.#givenClasses ??= givenClassesOf(this.#given));
  }

  #isClassGiven(cls: AnyClass | undefined): boolean {
    return cls !== undefined && this.#classesGiven().has(cls);
  }

  /**
   * Tells an object that holds something to transform, at any depth: an instance of a class with decorators, or a
   * promise. The search goes through what the transformation would walk, and not into what it would keep. It uses no
   * recursion, and reads each object once in a transformation.
   */
  #holdsDecorated(value: object): boolean {
    if (hasToJSON(value) || isIterable(value)) return false;
    const answers = (this.#answers ??= new Map<object, boolean>());
    const answer = answers.get(value);
    if (answer !== undefined) return answer;
    // The objects to read, each with those that hold it. The iteration of a Map goes on with what is added meanwhile.
    const holdersOf = new Map<object, object[]>([[value, []]]);
    const holding = new Set<object>();
    for (const holder of holdersOf.keys()) {
      for (const item of contentsOf(holder)) {
        if (!isObject(item) || this.isKept(item)) continue;
        const holders = holdersOf.get(item);
        if (holders !== undefined) holders.push(holder);
        else if (answers.get(item) ?? this.#isTransformed(item)) holding.add(holder);
        else if (!answers.has(item) && !this.#isClosed(item)) holdersOf.set(item, [holder]);
      }
    }
    // What holds an object that holds something to transform holds it too.
    for (const object of holding) holdersOf.get(object)?.forEach(holder => holding.add(holder));
    for (const object of holdersOf.keys()) answers.set(object, holding.has(object));
    return holding.has(value);
  }

  /** Tells what the transformation changes wherever it is: an instance of a class with decorators, or a promise. */
  #isTransformed(value: object): boolean {
    const cls = classOf(value);
    return isPromise(value) || (cls !== undefined && this.#classes.isDecorated(cls));
  }

  /** Tells an object that the transformation keeps with all that it holds, whatever that is. */
  #isClosed(value: object): boolean {
    if (isPlainObject(value) || isCollection(value) || isDateOrURL(value)) return false;
    return isBuiltInValue(value) || hasToJSON(value) || isIterable(value);
  }
}
