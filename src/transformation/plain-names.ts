import { TransformationType } from '../constants/transformation-type.constant.js';
import type { AnyClass, ClassTransformOptions, NamingPolicy } from '../interfaces/index.js';
import type { ClassView, PlainPath } from '../metadata/class-view.js';
import { getOrCreate } from '../utils/index.js';

/**
 * The error of two properties of a class that take one place in plain objects: one name, or one key of a path.
 *
 * @param cls - The class.
 * @param first - The property that took the place first.
 * @param second - The other property.
 * @param place - The name or the keys of the place, joined with dots.
 */
export function samePlaceError(cls: AnyClass, first: string, second: string, place: string): TypeError {
  return new TypeError(
    `The properties ${first} and ${second} of ${cls.name} take one place in plain objects, ${place}: give one of ` +
      'them another name or path with @Expose.',
  );
}

/** Tells a key that starts with one of the excluded prefixes. */
export function hasExcludedPrefix(key: string, { excludePrefixes }: ClassTransformOptions): boolean {
  return excludePrefixes?.some(prefix => key.startsWith(prefix)) === true;
}

/**
 * Tells whether a transformation takes the properties that no `@Expose` exposes: unless the strategy is `'excludeAll'`,
 * and with `excludeExtraneousValues` only those that the class declares, and only when the strategy is `'exposeAll'`,
 * set by the class, by the ancestor it takes its strategy from, or by the options.
 */
export function takesUnexposed(view: ClassView, options: ClassTransformOptions): boolean {
  const strategy = view.strategy === 'none' ? options.strategy : view.strategy;
  return options.excludeExtraneousValues ? strategy === 'exposeAll' : strategy !== 'excludeAll';
}

/** Tells whether a transformation takes one property that no `@Expose` exposes. */
function takesProperty(view: ClassView, property: string, options: ClassTransformOptions): boolean {
  if (view.hidden.has(property)) return false;
  // Transforming to a class, a key that an @Expose names fills only the properties whose @Expose gives that name.
  const isInput = view.names === TransformationType.PLAIN_TO_CLASS && options.namingPolicy === undefined;
  if (isInput && view.propertiesByName.has(property)) return false;
  // excludeExtraneousValues keeps the decorated properties even when ignoreDecorators ignores what they say.
  if (options.excludeExtraneousValues && options.ignoreDecorators) return view.decorated.has(property);
  return takesUnexposed(view, options);
}

/** The name in plain objects of a property whose `@Expose` gives it none: that of the naming policy, or its own. */
function defaultName({ target }: ClassView, property: string, { namingPolicy }: ClassTransformOptions): string {
  // The policy names the properties of classes: the keys of plain data keep their names.
  return namingPolicy === undefined || target === Object ? property : namingPolicy.toPlain(property);
}

/**
 * Where the plain objects of a transformation have a property of a class: at the name or the path that its `@Expose`
 * gives, at the name that the naming policy makes, or at its own name, which `instanceToInstance` always keeps.
 * Undefined when the transformation leaves the property out.
 *
 * @param view - What the decorators of the class say in the transformation.
 * @param property - The name of the property in the class.
 * @param options - The options of the transformation.
 */
export function plainPathOf(view: ClassView, property: string, options: ClassTransformOptions): PlainPath | undefined {
  const { names } = view;
  const given = view.exposed.get(property);
  if (given === undefined && !takesProperty(view, property, options)) return undefined;
  const isCopy = names === TransformationType.CLASS_TO_CLASS;
  const path = isCopy ? property : (given ?? defaultName(view, property, options));
  // The excluded prefixes are those of the keys that the transformation reads.
  const readKey = names !== TransformationType.PLAIN_TO_CLASS ? property : typeof path === 'string' ? path : path[0];
  return hasExcludedPrefix(readKey, options) ? undefined : path;
}

/**
 * The properties of a class that take each name in plain objects. Several `@Expose` may give one name; under a naming
 * policy, a name that the policy makes is the name of one property, and a second one that takes it throws a `TypeError`
 * that names both.
 *
 * @param view - What the decorators of the class say in the transformation.
 * @param places - The properties, each with its place: those at a path have no name, and are left out.
 * @param policy - The naming policy of the transformation.
 */
export function groupByName(
  view: ClassView,
  places: Iterable<readonly [property: string, place: PlainPath | undefined]>,
  policy: NamingPolicy | undefined,
): Map<string, string[]> {
  const properties = new Map<string, string[]>();
  const isNamed = (property: string): boolean => typeof view.exposed.get(property) === 'string';
  for (const [property, name] of places) {
    if (typeof name !== 'string') continue;
    const sharing = getOrCreate(properties, name, () => []);
    const [first] = sharing;
    if (first !== undefined && policy !== undefined && !(isNamed(first) && isNamed(property))) {
      throw samePlaceError(view.target, first, property, name);
    }
    sharing.push(property);
  }
  return properties;
}

/**
 * What the keys of the plain objects of a class fill, when the decorators of the class alone do not tell: with a naming
 * policy, and when `plainToInstance` reads what `instanceToPlain` wrote.
 */
export interface PlainNames {
  /** The known properties that each name fills. */
  readonly properties: ReadonlyMap<string, readonly string[]>;
  /** The names that fill nothing else: the known properties, and what the decorators name without using it. */
  readonly taken: ReadonlySet<string>;
  /** The naming policy, whose `toClass` gives the property of any other key. */
  readonly policy: NamingPolicy | undefined;
}

/**
 * Finds what the keys of the plain objects of a class fill. The known properties are those with decorators of this
 * library and those that a new instance has.
 *
 * @param view - What the decorators of the class say in the transformation.
 * @param ownKeys - The own keys of a new instance of the class.
 * @param options - The options of the transformation.
 */
export function getPlainNames(view: ClassView, ownKeys: readonly string[], options: ClassTransformOptions): PlainNames {
  const { namingPolicy: policy } = options;
  const known = [...new Set([...view.exposed.keys(), ...view.properties, ...ownKeys])];
  const places = known.map(property => [property, plainPathOf(view, property, options)] as const);
  const properties = groupByName(view, places, policy);
  const unusedNames = policy === undefined ? [] : [...view.unnamed].map(property => policy.toPlain(property));
  return { properties, taken: new Set([...known, ...view.reserved, ...unusedNames]), policy };
}

/**
 * The property that a key of a plain object fills when no known property has that name: the one that the naming policy
 * makes of the key, or else the key itself. Undefined when that is a known property, which only its own name fills, or a
 * name that is taken.
 */
export function unknownProperty(key: string, { taken, policy }: PlainNames): string | undefined {
  if (taken.has(key)) return undefined;
  const property = policy?.toClass?.(key) ?? key;
  return taken.has(property) ? undefined : property;
}
