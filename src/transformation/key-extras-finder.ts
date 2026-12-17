import { TransformationType } from '../constants/transformation-type.constant.js';
import type { AnyClass, ClassTransformOptions, NamingPolicy } from '../interfaces/index.js';
import type { ClassMetadata, PathExpose } from '../metadata/class-metadata.js';
import type { AnyObject } from '../utils/index.js';
import { newInstance } from './instances.js';
import { getPlainNames, type PlainNames } from './plain-names.js';
import { keepsDeclaredProperties, type KeyExtras } from './property-keys.js';

/**
 * The first keys of the paths that no property of a class claims, transforming to the class: they fill no property of
 * their own. A property claims a key that is its name, the name its `@Expose` gives, or under a naming policy its plain
 * name.
 */
function unclaimedRoots(
  paths: readonly PathExpose[],
  metadata: ClassMetadata,
  plainNames: PlainNames | undefined,
  newValue: AnyObject,
): ReadonlySet<string> {
  const { exposesByName } = metadata.direction(TransformationType.PLAIN_TO_CLASS);
  const roots = new Set<string>();
  for (const { options } of paths) {
    const [root] = options.path;
    const claimed =
      plainNames === undefined
        ? exposesByName.has(root) || metadata.properties.has(root) || Object.hasOwn(newValue, root)
        : plainNames.properties.has(root);
    if (!claimed) roots.add(root);
  }
  return roots;
}

/**
 * Finds, for one transformation, what else chooses the keys of the instances of classes: a naming policy, the declared
 * properties that `excludeExtraneousValues` keeps, and paths. It finds what depends on a class once per class.
 */
export class KeyExtrasFinder {
  readonly #type: TransformationType;
  readonly #options: ClassTransformOptions;
  /** The naming policy, which applies to plain objects only: instanceToInstance keeps the names. */
  readonly #policy: NamingPolicy | undefined;
  /** The properties that a new instance of each class has, transforming to a plain object. */
  #probes: Map<AnyClass, ReadonlySet<string>> | undefined;
  /** The plain names of the properties of each class, transforming to a class under a naming policy. */
  #names: Map<AnyClass, PlainNames> | undefined;

  constructor(type: TransformationType, options: ClassTransformOptions) {
    this.#type = type;
    this.#options = options;
    this.#policy = type === TransformationType.CLASS_TO_CLASS ? undefined : options.namingPolicy;
  }

  /**
   * What else chooses the keys of an object: undefined, at no cost, unless it is an instance of a class with which a
   * naming policy, the declared properties of `excludeExtraneousValues` or paths take part.
   *
   * @param cls - The class of the object.
   * @param metadata - The metadata of the class.
   * @param newValue - The new object being built.
   */
  find(cls: AnyClass | undefined, metadata: ClassMetadata | undefined, newValue: AnyObject): KeyExtras | undefined {
    if (cls === undefined || cls === Object || metadata === undefined) return undefined;
    const policy = this.#policy;
    const declared = keepsDeclaredProperties(metadata, this.#options)
      ? this.#declaredProperties(cls, newValue)
      : undefined;
    if (policy === undefined && declared === undefined && !metadata.hasPaths) return undefined;
    const type = this.#type;
    const paths = this.#options.ignoreDecorators ? [] : metadata.direction(type).paths;
    if (policy === undefined && declared === undefined && paths.length === 0) return undefined;
    const toClass = type === TransformationType.PLAIN_TO_CLASS;
    const plainNames = toClass && policy !== undefined ? this.#plainNames(cls, metadata, policy, newValue) : undefined;
    const pathRoots = toClass && paths.length > 0 ? unclaimedRoots(paths, metadata, plainNames, newValue) : undefined;
    return { cls, metadata, policy, plainNames, declared, paths, pathRoots };
  }

  /**
   * The properties that a new instance of a class has: the instance being built, or, transforming to a plain object,
   * one instance per class and transformation, made as the instances of the class are made. `createInstance` then
   * receives an empty object as the source, never the instance being transformed, whose extra properties would count as
   * declared if it copied them. A class whose constructor fails without arguments declares none, unless
   * `createInstance` builds the instance.
   */
  #declaredProperties(cls: AnyClass, newValue: AnyObject): ReadonlySet<string> {
    if (this.#type !== TransformationType.CLASS_TO_PLAIN) return new Set(Object.keys(newValue));
    const probes = (this.#probes ??= new Map<AnyClass, ReadonlySet<string>>());
    let properties = probes.get(cls);
    if (properties === undefined) {
      let instance: object = {};
      try {
        instance = newInstance(this.#options, cls, {});
      } catch (error) {
        if (this.#options.createInstance !== undefined) throw error;
      }
      properties = new Set(Object.keys(instance));
      probes.set(cls, properties);
    }
    return properties;
  }

  /** The plain names of the properties of a class under a naming policy, once per class and transformation. */
  #plainNames(cls: AnyClass, metadata: ClassMetadata, policy: NamingPolicy, newValue: AnyObject): PlainNames {
    const found = (this.#names ??= new Map<AnyClass, PlainNames>());
    let names = found.get(cls);
    if (names === undefined) {
      names = getPlainNames(cls, metadata, policy, Object.keys(newValue));
      found.set(cls, names);
    }
    return names;
  }
}
