import { TransformationType } from '../constants/transformation-type.constant.js';
import type { AnyClass, ExposeMetadata, NamingPolicy } from '../interfaces/index.js';
import type { ClassMetadata } from '../metadata/class-metadata.js';

/**
 * The names that a naming policy gives the known properties of a class in plain objects, when transforming to the
 * class. The known properties are those with decorators of this library and those that a new instance has.
 */
export interface PlainNames {
  /** The naming policy. */
  readonly policy: NamingPolicy;
  /** The known property that each plain name names. */
  readonly properties: ReadonlyMap<string, string>;
  /** The known properties, by their names in the class. */
  readonly known: ReadonlySet<string>;
}

/**
 * The name that an `@Expose` gives its property in plain objects, or undefined when it gives none: an empty name is
 * no name, as in 0.5.
 */
export function renamedTo(expose: ExposeMetadata | undefined): string | undefined {
  const name = expose?.options.name;
  return name === '' ? undefined : name;
}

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

/**
 * The plain names of the known properties of a class, which must all differ: two properties with one plain name
 * throw a `TypeError` that names them. A property that `@Expose` places at a path has no plain name.
 *
 * @param cls - The class.
 * @param metadata - The metadata of the class.
 * @param policy - The naming policy of the transformation.
 * @param ownKeys - The own keys of a new instance of the class.
 */
export function getPlainNames(
  cls: AnyClass,
  metadata: ClassMetadata,
  policy: NamingPolicy,
  ownKeys: readonly string[],
): PlainNames {
  const { exposes } = metadata.direction(TransformationType.PLAIN_TO_CLASS);
  const known = new Set([...metadata.properties, ...ownKeys]);
  const properties = new Map<string, string>();
  for (const property of known) {
    const expose = exposes.get(property);
    if (expose?.options.path !== undefined) continue;
    const plainName = renamedTo(expose) ?? policy.toPlain(property);
    const other = properties.get(plainName);
    if (other !== undefined) throw samePlaceError(cls, other, property, plainName);
    properties.set(plainName, property);
  }
  return { policy, properties, known };
}

/**
 * The property that a key of a plain object fills under a naming policy: the known property whose plain name the key
 * is. A known property is never filled under another spelling, such as its name in the class; any other key goes to
 * `toClass` of the policy, or stays as it is. Undefined when the key fills nothing.
 */
export function namedProperty(key: string, names: PlainNames): string | undefined {
  const property = names.properties.get(key);
  if (property !== undefined) return property;
  if (names.known.has(key)) return undefined;
  const converted = names.policy.toClass?.(key) ?? key;
  return names.known.has(converted) ? undefined : converted;
}
