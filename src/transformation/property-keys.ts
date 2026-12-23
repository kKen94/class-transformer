import { TransformationType } from '../constants/transformation-type.constant.js';
import type { AnyClass, ClassTransformOptions } from '../interfaces/index.js';
import { getClassMetadata } from '../metadata/class-metadata.js';
import type { ClassView, PlainPath } from '../metadata/class-view.js';
import { isArrayIndex } from '../utils/index.js';
import type { KeyExtrasFinder } from './key-extras-finder.js';
import type { Walk } from './object-writes.js';
import {
  groupByName,
  hasExcludedPrefix,
  plainPathOf,
  type PlainNames,
  takesUnexposed,
  unknownProperty,
} from './plain-names.js';

/** What chooses the keys of the instances of a class besides its decorators. */
export interface KeyExtras {
  /** The properties that a new instance of the class has, the only ones that `excludeExtraneousValues` keeps. */
  readonly declared: ReadonlySet<string> | undefined;
  /** What the keys of a plain object fill, transforming to the class, when its decorators alone do not tell. */
  readonly plainNames: PlainNames | undefined;
}

/**
 * The own enumerable keys of an object. The indices of an array are its elements, which are none of its properties:
 * only its other keys are, such as the fields of an instance of a subclass of `Array`. Its length is not enumerable.
 */
function ownKeysOf(object: object): string[] {
  const keys = Object.keys(object);
  if (!Array.isArray(object)) return keys;
  // Object.keys lists the indices first, in ascending order: when the key of the last element is in its place, the
  // array has no holes, and its other keys follow its indices. A sparse array has its keys sorted out one by one.
  const { length } = object;
  return keys[length - 1] === String(length - 1) ? keys.slice(length) : keys.filter(key => !isArrayIndex(key));
}

/** The own keys of an object without a class: its data, which keeps its names, and which no strategy leaves out. */
function getDataKeys(object: object, options: ClassTransformOptions): Map<string, PlainPath> {
  const keys = new Map<string, PlainPath>();
  for (const key of ownKeysOf(object)) if (!hasExcludedPrefix(key, options)) keys.set(key, key);
  return keys;
}

/** The own properties of an instance, but for those at a path, which come after them. */
function getOwnProperties(
  view: ClassView,
  instance: object,
  options: ClassTransformOptions,
  declared: ReadonlySet<string> | undefined,
): Map<string, PlainPath> {
  const keys = new Map<string, PlainPath>();
  for (const property of ownKeysOf(instance)) {
    const path = declared?.has(property) === false ? undefined : plainPathOf(view, property, options);
    if (typeof path === 'string') keys.set(property, path);
  }
  return keys;
}

/**
 * Tells whether a key of a plain object that no `@Expose` in use names fills the property of its own name. A key that
 * an `@Expose` reserves does so only when the class has that property: with a decorator, or on its new instances.
 */
function fillsItself(key: string, view: ClassView, newValue: object, options: ClassTransformOptions): boolean {
  if (view.reserved.has(key) && !view.properties.has(key) && !Object.hasOwn(newValue, key)) return false;
  return plainPathOf(view, key, options) === key;
}

/** The properties of the new instance that the keys of a plain object fill. */
function getFilledProperties(
  view: ClassView,
  object: object,
  newValue: object,
  options: ClassTransformOptions,
  extras: KeyExtras | undefined,
): Map<string, PlainPath> {
  const keys = new Map<string, string>();
  const plainNames = extras?.plainNames;
  const byName = plainNames === undefined ? view.propertiesByName : plainNames.properties;
  for (const key of ownKeysOf(object)) {
    const named = byName.get(key);
    if (named !== undefined) for (const property of named) keys.set(property, key);
    else if (plainNames !== undefined) {
      const property = unknownProperty(key, plainNames);
      if (property !== undefined) keys.set(property, key);
    } else if (fillsItself(key, view, newValue, options)) keys.set(key, key);
  }
  const declared = extras?.declared;
  if (declared === undefined && !options.excludePrefixes?.length) return keys;
  for (const [property, key] of keys) {
    // The excluded prefixes are those of the keys that the transformation reads.
    const readKey = view.names === TransformationType.PLAIN_TO_CLASS ? key : property;
    if (declared?.has(property) === false || hasExcludedPrefix(readKey, options)) keys.delete(property);
  }
  return keys;
}

/**
 * Removes the properties of an instance of a subclass that the class named by its place leaves out.
 *
 * @param keys - The properties of the instance.
 * @param bound - What the decorators of the named class say.
 * @param options - The options of the transformation.
 * @param declared - The properties that `excludeExtraneousValues` keeps in the named class.
 */
function keepWithin(
  keys: Map<string, PlainPath>,
  bound: ClassView,
  options: ClassTransformOptions,
  declared: ReadonlySet<string> | undefined,
): void {
  for (const property of keys.keys()) {
    const isExtraneous = declared?.has(property) === false && !bound.exposed.has(property);
    if (isExtraneous || plainPathOf(bound, property, options) === undefined) keys.delete(property);
  }
}

/**
 * The properties of an object to transform, in order, each with its place in plain objects: its name there, or the keys
 * of its path. The strategy, `@Expose`, `@Exclude`, groups, versions, prefixes and the naming policy choose them. First
 * come those that the object has, then the other exposed ones, and those at a path. The indices of an array are its
 * elements, never its properties.
 *
 * @param walk - The object being transformed, the new object, and what the decorators of its class say.
 * @param type - The direction of the transformation.
 * @param options - The options of the transformation.
 * @param finder - Finds what else chooses the keys of the instances of a class, when an option turns it on.
 */
export function getPropertyKeys(
  { value, newValue, view, bound }: Pick<Walk, 'value' | 'newValue' | 'view' | 'bound'>,
  type: TransformationType,
  options: ClassTransformOptions,
  finder?: KeyExtrasFinder,
): Map<string, PlainPath> {
  if (view === undefined) return getDataKeys(value, options);
  const toPlain = type === TransformationType.CLASS_TO_PLAIN;
  const extras = finder?.find(view, toPlain ? undefined : newValue);
  let keys: Map<string, PlainPath>;
  if (!takesUnexposed(view, options)) keys = new Map();
  else if (type !== TransformationType.PLAIN_TO_CLASS) keys = getOwnProperties(view, value, options, extras?.declared);
  else keys = getFilledProperties(view, value, newValue, options, extras);
  const exposed = options.excludeExtraneousValues && options.ignoreDecorators ? view.decorated : view.exposed.keys();
  for (const property of exposed) {
    const path = keys.has(property) ? undefined : plainPathOf(view, property, options);
    if (path !== undefined) keys.set(property, path);
  }
  if (bound !== undefined) keepWithin(keys, bound, options, finder?.find(bound, undefined).declared);
  // Under a naming policy, two properties of the object may not take one name.
  if (toPlain && options.namingPolicy !== undefined) groupByName(view, keys, options.namingPolicy);
  // An index that @Expose() names, in a subclass of Array.
  if (Array.isArray(value)) for (const key of keys.keys()) if (isArrayIndex(key)) keys.delete(key);
  return keys;
}

/**
 * The own properties of an instance of a subclass of `Date` or `URL`, each with its name in the class as its key on the
 * copy. They are part of what the instance is, such as the time zone of a date: only the decorators of the class leave
 * some out, never the options that choose the properties of objects or name them.
 *
 * @param cls - The class of the copy.
 * @param walk - The instance being copied, and its copy.
 * @param options - The options of the transformation.
 */
export function getStateKeys(
  cls: AnyClass,
  { value, newValue }: Walk,
  { groups, version, ignoreDecorators }: ClassTransformOptions,
): Map<string, PlainPath> {
  // A decorator applies to both transformations that make instances, or to none: the names are those of the class here.
  const type = TransformationType.CLASS_TO_CLASS;
  const options = { groups, version, ignoreDecorators };
  const view = getClassMetadata(cls).view(type, options);
  return getPropertyKeys({ value, newValue, view, bound: undefined }, type, options);
}
