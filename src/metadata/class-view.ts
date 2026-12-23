import { TransformationType } from '../constants/transformation-type.constant.js';
import type {
  AnyClass,
  ClassTransformOptions,
  ExcludeMetadata,
  ExcludeOptions,
  ExposeMetadata,
  PropertyMetadata,
  ScopeOptions,
  TransformMetadata,
  TypeMetadata,
} from '../interfaces/index.js';
import { getOrCreate } from '../utils/index.js';

/** The keys of the place of a property in nested plain objects, which `@Expose` checked. */
export type PathKeys = readonly [string, string, ...string[]];

/** Where a property is in plain objects: its name there, or the keys of its path. */
export type PlainPath = string | PathKeys;

/** A decorator that its options limit to a direction, to groups or to versions. */
interface Scoped {
  readonly options: ScopeOptions;
}

/** An `@Expose()` or an `@Exclude()` on a class: the strategy that it gives the class. */
export interface ClassStrategy extends Scoped {
  readonly target: AnyClass;
  readonly strategy: 'excludeAll' | 'exposeAll';
}

/** The condition of an `@Exclude({ if })` on a property. */
interface ExcludeCondition {
  /** The class that has the decorator. */
  readonly target: AnyClass;
  /** Tells whether it leaves the property out of an object. */
  readonly isExcluded: NonNullable<ExcludeOptions['if']>;
}

/** What the decorators of a class and of its ancestors say, whatever the transformation. */
export interface ClassDecorators {
  readonly target: AnyClass;
  /** `@Type` by property: the top one of the class, or else of its nearest ancestor that has one. */
  readonly types: ReadonlyMap<string, TypeMetadata>;
  /**
   * `@Expose` on the properties: those of the ancestors, the nearest first, then those of the class, each in the order
   * they were applied, from bottom to top.
   */
  readonly exposes: readonly PropertyMetadata<ExposeMetadata>[];
  /** `@Exclude` on the properties, in the same order. */
  readonly excludes: readonly PropertyMetadata<ExcludeMetadata>[];
  /** `@Transform`, in the order the functions run: the ancestors first, and a class from top to bottom. */
  readonly transforms: readonly TransformMetadata[];
  /** `@Expose` and `@Exclude` on the class itself, then on each of its ancestors, the nearest first. */
  readonly strategies: readonly ClassStrategy[];
  /** The properties with a decorator of the class or of its ancestors, or with a rule of class-validator. */
  readonly properties: ReadonlySet<string>;
  /** Whether the class or an ancestor has rules of class-validator, on its properties or on itself. */
  readonly isValidated: boolean;
}

/**
 * What the decorators of a class and of its ancestors say in one transformation: those of its direction, in its groups
 * and version. The names, the exclusions and the strategy are those of the plain objects of the transformation, the
 * functions those of its own direction: the two differ only when `plainToInstance` reads what `instanceToPlain` wrote.
 */
export interface ClassView {
  readonly target: AnyClass;
  /** The direction whose names the plain objects have, `CLASS_TO_CLASS` when there are none. */
  readonly names: TransformationType;
  /** `@Type` by property. */
  readonly types: ReadonlyMap<string, TypeMetadata>;
  /** The `@Transform` that apply to each property, in the order the functions run: none with `ignoreDecorators`. */
  readonly transforms: ReadonlyMap<string, readonly TransformMetadata[]>;
  /** The properties with any decorator, whether it applies or not, or with a rule of class-validator. */
  readonly properties: ReadonlySet<string>;
  /** Whether the class or an ancestor has rules of class-validator, on its properties or on itself. */
  readonly isValidated: boolean;
  /** The properties with an `@Expose` or an `@Exclude` of this direction, in its groups and versions or not. */
  readonly decorated: ReadonlySet<string>;
  /** The strategy that the class takes from its decorators, or from its nearest ancestor with one that applies. */
  readonly strategy: 'excludeAll' | 'exposeAll' | 'none';
  /**
   * The exposed properties, those of the ancestors first, each with the place that the `@Expose` used gives it: null
   * when it gives neither a name nor a path.
   */
  readonly exposed: ReadonlyMap<string, PlainPath | null>;
  /** The exposed properties by their name in plain objects, but for those at a path. */
  readonly propertiesByName: ReadonlyMap<string, readonly string[]>;
  /** Whether an `@Expose` gives a path. */
  readonly hasPaths: boolean;
  /** The properties left out of every object: excluded, or out of the groups and versions of their `@Expose`. */
  readonly hidden: ReadonlySet<string>;
  /**
   * By property, the conditions that leave it out of the objects for which one of them is true; undefined when no
   * property has one, as in most classes.
   */
  readonly conditions: ReadonlyMap<string, readonly ExcludeCondition[]> | undefined;
  /**
   * The keys of plain objects that `@Expose` speaks of and that fill no property by themselves: the first keys of the
   * paths and, in those that a client writes, the names of the `@Expose` that are not used.
   */
  readonly reserved: ReadonlySet<string>;
  /**
   * The properties whose name by the naming policy fills nothing either, in the plain objects that a client writes:
   * those left out, and those with an `@Expose` that gives no name and is not used.
   */
  readonly unnamed: ReadonlySet<string>;
}

/** Tells whether a decorator applies to a direction: `toClassOnly` and `toPlainOnly` limit it to one. */
function appliesTo({ toClassOnly, toPlainOnly }: ScopeOptions, type: TransformationType): boolean {
  if (toClassOnly === true && toPlainOnly === true) return true;
  if (toClassOnly === true) return type !== TransformationType.CLASS_TO_PLAIN;
  if (toPlainOnly === true) return type === TransformationType.CLASS_TO_PLAIN;
  return true;
}

/**
 * Tells whether a decorator limited to groups or versions takes part in a transformation. With groups in the options,
 * it takes part when it has no groups or shares one; without, when it has no groups. With a version in the options, it
 * takes part from its `since` version, included, to its `until` version, excluded, where 0 is a version like any
 * other.
 */
export function isInScope(scope: ScopeOptions, options: ClassTransformOptions): boolean {
  const { version, groups } = options;
  if (version !== undefined) {
    if (scope.since !== undefined && version < scope.since) return false;
    if (scope.until !== undefined && version >= scope.until) return false;
  }
  if (groups?.length) return !scope.groups || groups.some(group => scope.groups?.includes(group));
  return !scope.groups?.length;
}

/**
 * The place that an `@Expose` gives its property in plain objects, or null when it gives none: an empty name is no
 * name, as in 0.5.
 */
function placeOf({ options: { name, path } }: ExposeMetadata): PlainPath | null {
  if (path !== undefined) return path as PathKeys;
  return name === undefined || name === '' ? null : name;
}

/**
 * The `@Expose` of each property on the class, or else on the nearest ancestor that has one: they replace those of the
 * farther ancestors.
 *
 * @param exposes - Those of the ancestors, the nearest first, then those of the class.
 */
function nearestExposes(
  exposes: readonly PropertyMetadata<ExposeMetadata>[],
  target: AnyClass,
): Map<string, PropertyMetadata<ExposeMetadata>[]> {
  const nearest = new Map<string, PropertyMetadata<ExposeMetadata>[]>();
  for (const expose of exposes) {
    const list = nearest.get(expose.propertyName);
    const holder = list?.[0]?.target;
    if (list !== undefined && holder === expose.target) list.push(expose);
    else if (list === undefined || expose.target === target) nearest.set(expose.propertyName, [expose]);
  }
  return nearest;
}

/** The strategy of the nearest class with a decorator that applies: 'none' when `@Expose` and `@Exclude` both do. */
function nearestStrategy(applying: readonly ClassStrategy[]): ClassView['strategy'] {
  const [first] = applying;
  if (first === undefined) return 'none';
  const isMixed = applying.some(({ target, strategy }) => target === first.target && strategy !== first.strategy);
  return isMixed ? 'none' : first.strategy;
}

/** The part of a view that `@Expose` and `@Exclude` decide. */
type Exposure = Omit<
  ClassView,
  'target' | 'names' | 'types' | 'transforms' | 'properties' | 'isValidated' | 'decorated'
>;

/** What `@Expose` and `@Exclude` decide with `ignoreDecorators`. */
const NO_EXPOSURE: Exposure = {
  strategy: 'none',
  exposed: new Map(),
  propertiesByName: new Map(),
  hasPaths: false,
  hidden: new Set(),
  conditions: undefined,
  reserved: new Set(),
  unnamed: new Set(),
};

/** Finds what `@Expose` and `@Exclude` decide for the plain objects of one direction. */
function resolveExposure(
  { target, exposes, excludes, strategies }: ClassDecorators,
  names: TransformationType,
  options: ClassTransformOptions,
): Exposure {
  const applies = ({ options: scope }: Scoped): boolean => appliesTo(scope, names);
  const isUsable = ({ options: scope }: Scoped): boolean => isInScope(scope, options);
  const isInUse = (decorator: Scoped): boolean => applies(decorator) && isUsable(decorator);

  const applying = exposes.filter(applies);
  const nearest = nearestExposes(applying, target);
  // An @Expose limited to the other direction never opens the property to everyone in this one.
  const inOther = exposes.filter(({ propertyName }) => !nearest.has(propertyName));
  const candidates = [...nearest, ...nearestExposes(inOther, target)];
  const hidden = new Set(candidates.filter(([, list]) => !list.some(isUsable)).map(([property]) => property));
  let conditions: Map<string, ExcludeCondition[]> | undefined;
  for (const { target: holder, propertyName, options: own } of excludes.filter(isInUse)) {
    if (own.if === undefined) {
      hidden.add(propertyName);
      continue;
    }
    conditions ??= new Map<string, ExcludeCondition[]>();
    getOrCreate(conditions, propertyName, () => []).push({ target: holder, isExcluded: own.if });
  }

  const used = new Set<ExposeMetadata>();
  const exposed = new Map<string, PlainPath | null>();
  const propertiesByName = new Map<string, string[]>();
  for (const [property, list] of nearest) {
    const expose = hidden.has(property) ? undefined : list.filter(isUsable).at(-1);
    if (expose === undefined) continue;
    const place = placeOf(expose);
    const name = place ?? property;
    used.add(expose);
    exposed.set(property, place);
    if (typeof name === 'string') getOrCreate(propertiesByName, name, () => []).push(property);
  }

  const roots = applying.map(({ options: { path } }) => path?.[0]).filter(root => root !== undefined);
  const reserved = new Set(roots);
  // What instanceToPlain wrote holds a name that is not used only for a property of that name.
  const isInput = names === TransformationType.PLAIN_TO_CLASS;
  const unnamed = new Set<string>();
  if (isInput) for (const property of hidden) unnamed.add(property);
  for (const expose of applying) {
    if (!isInput || used.has(expose)) continue;
    const place = placeOf(expose);
    if (place === null) unnamed.add(expose.propertyName);
    else if (typeof place === 'string') reserved.add(place);
  }
  const strategy = nearestStrategy(strategies.filter(isInUse));
  return { strategy, exposed, propertiesByName, hasPaths: roots.length > 0, hidden, conditions, reserved, unnamed };
}

/**
 * Finds what the decorators of a class say in a transformation.
 *
 * @param decorators - The decorators of the class and of its ancestors.
 * @param names - The direction whose names the plain objects of the transformation have.
 * @param type - The direction of the transformation, whose functions run.
 * @param options - The options of the transformation.
 */
export function createClassView(
  decorators: ClassDecorators,
  names: TransformationType,
  type: TransformationType,
  options: ClassTransformOptions,
): ClassView {
  const { target, types, properties, isValidated } = decorators;
  const transforms = new Map<string, TransformMetadata[]>();
  for (const transform of options.ignoreDecorators ? [] : decorators.transforms) {
    if (!appliesTo(transform.options, type) || !isInScope(transform.options, options)) continue;
    getOrCreate(transforms, transform.propertyName, () => []).push(transform);
  }
  const decorated = new Set<string>();
  for (const { propertyName, options: scope } of [...decorators.exposes, ...decorators.excludes]) {
    if (appliesTo(scope, names)) decorated.add(propertyName);
  }
  const exposure = options.ignoreDecorators ? NO_EXPOSURE : resolveExposure(decorators, names, options);
  return { target, names, types, transforms, properties, isValidated, decorated, ...exposure };
}
