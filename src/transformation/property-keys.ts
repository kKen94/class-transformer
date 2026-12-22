import { TransformationType } from '../constants/transformation-type.constant.js';
import type {
  AnyClass,
  ClassTransformOptions,
  ExposeMetadata,
  NamingPolicy,
  PropertyMetadata,
} from '../interfaces/index.js';
import { type ClassMetadata, exposedName, type PathExpose } from '../metadata/class-metadata.js';
import { isArrayIndex } from '../utils/index.js';
import { namedProperty, type PlainNames, renamedTo, samePlaceError } from './plain-names.js';

/**
 * The groups and versions that limit a decorator.
 */
interface Scope {
  readonly groups?: readonly string[] | undefined;
  readonly since?: number | undefined;
  readonly until?: number | undefined;
}

/**
 * What else chooses the keys of an instance of a class, when the options or the decorators of the class turn on a
 * naming policy, the declared properties of `excludeExtraneousValues`, or paths.
 */
export interface KeyExtras {
  /** The class, which the errors name. */
  readonly cls: AnyClass;
  /** The metadata of the class. */
  readonly metadata: ClassMetadata;
  /** The naming policy, transforming to a class or to a plain object. */
  readonly policy: NamingPolicy | undefined;
  /** The plain names of the known properties of the class, transforming to the class under a naming policy. */
  readonly plainNames: PlainNames | undefined;
  /** The properties that a new instance of the class has, which `excludeExtraneousValues` keeps. */
  readonly declared: ReadonlySet<string> | undefined;
  /** The `@Expose` of the properties at a path, which the transformation reads or writes after the others. */
  readonly paths: readonly PathExpose[];
  /** The plain keys that the first key of a path takes, transforming to a class: they fill no property. */
  readonly pathRoots: ReadonlySet<string> | undefined;
}

/**
 * Tells whether a decorator limited to groups or versions takes part in a transformation. With groups in the options,
 * it takes part when it has no groups or shares one; without, when it has no groups. With a version in the options, it
 * takes part from its `since` version, included, to its `until` version, excluded, where 0 is a version like any
 * other.
 */
export function isInScope(scope: Scope, options: ClassTransformOptions): boolean {
  const { version, groups } = options;
  if (version !== undefined) {
    if (scope.since !== undefined && version < scope.since) return false;
    if (scope.until !== undefined && version >= scope.until) return false;
  }
  if (groups?.length) return !scope.groups || groups.some(group => scope.groups?.includes(group));
  return !scope.groups?.length;
}

/**
 * Tells whether the groups and versions of a property let it take part: the ones of the `@Expose` that applies in
 * this direction, or else of the one that applies in the other, so that a decorator limited to one direction never
 * opens the property to everyone in the other.
 */
function isExposed(
  metadata: ClassMetadata,
  propertyName: string,
  expose: PropertyMetadata<ExposeMetadata> | undefined,
  options: ClassTransformOptions,
): boolean {
  const scope = expose ?? metadata.exposes.get(propertyName);
  return !scope || isInScope(scope.options, options);
}

/**
 * Tells whether `excludeExtraneousValues` keeps the properties that a new instance of the class has, besides the
 * exposed ones: with `@Expose()` on the class or on the ancestor it takes its strategy from, or the `'exposeAll'`
 * strategy given in the options.
 */
export function keepsDeclaredProperties(metadata: ClassMetadata, options: ClassTransformOptions): boolean {
  if (!options.excludeExtraneousValues || options.ignoreDecorators) return false;
  return metadata.strategy === 'exposeAll' || (metadata.strategy === 'none' && options.strategy === 'exposeAll');
}

/**
 * Adds a key of a plain object, with the property it fills, unless it fills none, or the property is excluded, out of
 * the groups and versions of the transformation, or not among the declared properties to keep. A key fills the
 * property that the `@Expose` of this direction names so, or the property of its own name, unless `@Expose` gives that
 * property another name or a path; under a naming policy, the property whose plain name it is.
 */
function addPlainKey(
  keys: Map<string, string>,
  key: string,
  metadata: ClassMetadata,
  options: ClassTransformOptions,
  extras: KeyExtras | undefined,
  declared?: ReadonlySet<string>,
): void {
  if (keys.has(key) || extras?.pathRoots?.has(key) === true) return;
  const { exposes, exposesByName, excluded } = metadata.direction(TransformationType.PLAIN_TO_CLASS);
  let property: string | undefined;
  let expose: PropertyMetadata<ExposeMetadata> | undefined;
  if (extras?.plainNames === undefined) {
    expose = exposesByName.get(key);
    property = expose?.propertyName ?? (exposes.has(key) ? undefined : key);
  } else {
    property = namedProperty(key, extras.plainNames);
    expose = property === undefined ? undefined : exposes.get(property);
  }
  if (property === undefined || (declared !== undefined && !declared.has(property))) return;
  if (!excluded.has(property) && isExposed(metadata, property, expose, options)) keys.set(key, property);
}

/**
 * Adds a property of an instance, with its key on the new object: the name that the `@Expose` of this direction gives
 * it, or the one of the naming policy. A property at a path is left to the paths, transforming to a plain object.
 */
function addInstanceKey(
  keys: Map<string, string>,
  key: string,
  metadata: ClassMetadata,
  type: TransformationType,
  options: ClassTransformOptions,
  extras: KeyExtras | undefined,
  declared?: ReadonlySet<string>,
): void {
  const { exposes, excluded } = metadata.direction(type);
  const expose = exposes.get(key);
  if (keys.has(key) || excluded.has(key) || (declared !== undefined && !declared.has(key))) return;
  if (!isExposed(metadata, key, expose, options)) return;
  if (type === TransformationType.CLASS_TO_PLAIN && expose?.options.path !== undefined) return;
  // The names of @Expose and of the naming policy are those of plain objects: instanceToInstance keeps the names of the
  // class, and has no naming policy.
  const policy = extras?.policy;
  if (policy !== undefined) keys.set(key, renamedTo(expose) ?? policy.toPlain(key));
  else keys.set(key, expose && type !== TransformationType.CLASS_TO_CLASS ? exposedName(expose) : key);
}

/**
 * The keys of the exposed properties, as the source holds them: their names in plain objects when transforming to a
 * class, their names in the class otherwise. The properties at a path are left to the paths.
 */
function exposedKeys(
  metadata: ClassMetadata,
  type: TransformationType,
  extras: KeyExtras | undefined,
): Iterable<string> {
  const { exposes, exposesByName } = metadata.direction(type);
  if (type !== TransformationType.PLAIN_TO_CLASS) return exposes.keys();
  const policy = extras?.policy;
  if (policy === undefined) return exposesByName.keys();
  return [...exposesByName.values()].map(expose => renamedTo(expose) ?? policy.toPlain(expose.propertyName));
}

/**
 * The keys that decorators choose: the own keys of the object, then the ones of the exposed properties. With
 * `excludeExtraneousValues`, the own keys are left out, but for those of the declared properties to keep.
 */
function getDecoratedKeys(
  metadata: ClassMetadata,
  ownKeys: readonly string[],
  type: TransformationType,
  options: ClassTransformOptions,
  extras: KeyExtras | undefined,
): Map<string, string> {
  const keys = new Map<string, string>();
  const declared = options.excludeExtraneousValues ? extras?.declared : undefined;
  for (const key of options.excludeExtraneousValues && declared === undefined ? [] : ownKeys) {
    if (type === TransformationType.PLAIN_TO_CLASS) addPlainKey(keys, key, metadata, options, extras, declared);
    else addInstanceKey(keys, key, metadata, type, options, extras, declared);
  }
  for (const key of exposedKeys(metadata, type, extras)) {
    if (type === TransformationType.PLAIN_TO_CLASS) addPlainKey(keys, key, metadata, options, extras);
    else addInstanceKey(keys, key, metadata, type, options, extras);
  }
  return keys;
}

/**
 * Each key with its key on the new object: the key itself, or under a naming policy the name it gives, so that
 * `ignoreDecorators` still follows the policy.
 */
function sameKeys(
  keys: readonly string[],
  type: TransformationType,
  policy: NamingPolicy | undefined,
): Map<string, string> {
  const map = new Map<string, string>();
  for (const key of keys) {
    if (policy === undefined) map.set(key, key);
    else if (type === TransformationType.CLASS_TO_PLAIN) map.set(key, policy.toPlain(key));
    else map.set(key, policy.toClass?.(key) ?? key);
  }
  return map;
}

/** Fails when two properties of an instance have one name in plain objects under a naming policy. */
function checkPlainNames(keys: ReadonlyMap<string, string>, cls: AnyClass): void {
  const properties = new Map<string, string>();
  for (const [property, plainName] of keys) {
    const other = properties.get(plainName);
    if (other !== undefined) throw samePlaceError(cls, other, property, plainName);
    properties.set(plainName, property);
  }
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

/**
 * The keys of an object to transform, in order, each with its key on the new object. The strategy, `@Expose`,
 * `@Exclude`, groups, versions, prefixes and the naming policy choose them; the properties at a path are left out, for
 * the transformation reads or writes them after the others. The indices of an array are its elements, never its
 * properties.
 *
 * @param metadata - The metadata of the class of the object; undefined for an object without a class.
 * @param object - The object being transformed.
 * @param type - The direction of the transformation.
 * @param options - The options of the transformation.
 * @param extras - What else chooses the keys of an instance of a class, when anything does.
 */
export function getPropertyKeys(
  metadata: ClassMetadata | undefined,
  object: object,
  type: TransformationType,
  options: ClassTransformOptions,
  extras?: KeyExtras,
): Map<string, string> {
  // ignoreDecorators ignores the @Exclude() or @Expose() of the class, or of the ancestor it takes its strategy from.
  let strategy = options.ignoreDecorators === true ? 'none' : (metadata?.strategy ?? 'none');
  if (strategy === 'none') strategy = options.strategy ?? 'exposeAll';
  const ownKeys = strategy === 'exposeAll' ? ownKeysOf(object) : [];

  let keys: Map<string, string>;
  if (metadata === undefined) {
    keys = sameKeys(ownKeys, type, undefined);
  } else if (options.ignoreDecorators) {
    // The decorators have no effect, but excludeExtraneousValues still keeps only the decorated properties.
    const { exposedProperties, excludedProperties } = metadata.direction(type);
    const sourceKeys = options.excludeExtraneousValues ? [...exposedProperties, ...excludedProperties] : ownKeys;
    keys = sameKeys(sourceKeys, type, extras?.policy);
  } else {
    keys = getDecoratedKeys(metadata, ownKeys, type, options, extras);
  }

  const { excludePrefixes } = options;
  if (excludePrefixes?.length) {
    for (const key of keys.keys()) {
      if (excludePrefixes.some(prefix => key.startsWith(prefix))) keys.delete(key);
    }
  }
  if (extras?.policy !== undefined && type === TransformationType.CLASS_TO_PLAIN) checkPlainNames(keys, extras.cls);
  // An index that @Expose() names, in a subclass of Array.
  if (Array.isArray(object)) for (const key of keys.keys()) if (isArrayIndex(key)) keys.delete(key);
  return keys;
}

/**
 * The keys of the own properties of an instance of a subclass of `Date` or `URL`, each with itself, its name in the
 * class, as its key on the copy. They are part of what the instance is, such as the time zone of a date: only the
 * decorators of the class leave some out, never the options that choose the properties of objects or name them.
 *
 * @param metadata - The metadata of the class of the copy.
 * @param object - The instance being copied.
 * @param options - The options of the transformation.
 */
export function getStateKeys(
  metadata: ClassMetadata | undefined,
  object: object,
  { groups, version, ignoreDecorators }: ClassTransformOptions,
): Map<string, string> {
  // A decorator applies to both transformations that make instances, or to none: the names are those of the class here.
  const type = TransformationType.CLASS_TO_CLASS;
  return getPropertyKeys(metadata, object, type, { groups, version, ignoreDecorators });
}

/**
 * The properties at a path that take part in a transformation: in its groups and versions, not excluded, and whose
 * source key, the first key of the path or the name of the property, has none of the excluded prefixes.
 *
 * @param metadata - The metadata of the class of the object.
 * @param type - The direction of the transformation, to a class or to a plain object.
 * @param options - The options of the transformation.
 * @param paths - The `@Expose` of the properties at a path of the class.
 */
export function getPathProperties(
  metadata: ClassMetadata,
  type: TransformationType,
  options: ClassTransformOptions,
  paths: readonly PathExpose[],
): PathExpose[] {
  const { excluded } = metadata.direction(type);
  const prefixes = options.excludePrefixes ?? [];
  return paths.filter(expose => {
    const sourceKey = type === TransformationType.PLAIN_TO_CLASS ? expose.options.path[0] : expose.propertyName;
    if (excluded.has(expose.propertyName) || !isInScope(expose.options, options)) return false;
    return !prefixes.some(prefix => sourceKey.startsWith(prefix));
  });
}
