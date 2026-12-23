import type {
  AnyClass,
  DiscriminatorDescriptor,
  DiscriminatorMetadata,
  DiscriminatorSubType,
  TypeMetadata,
} from '../interfaces/index.js';
import { type AnyObject, getOrCreate, isObject } from '../utils/index.js';

/** Where a discriminator is declared: on a class, or in the `@Type` of one of its properties. */
export type DiscriminatorPlace = Pick<DiscriminatorMetadata | TypeMetadata, 'target' | 'propertyName'>;

/** How an error names a discriminator: by its property, and by where it is declared. */
export function describeDiscriminator(property: string, { target, propertyName }: DiscriminatorPlace): string {
  const place = propertyName === undefined ? `@Discriminator() on ${target.name}` : `${target.name}.${propertyName}`;
  return `The discriminator "${property}" of ${place}`;
}

/**
 * The classes that a discriminator tells apart, once its functions have been called.
 */
export interface Subtypes {
  /** The property of the plain objects that names the class. */
  readonly property: string;
  /** The classes with their names, in the order of the declaration. */
  readonly list: readonly Readonly<DiscriminatorSubType>[];
  /** The class of a value whose name is missing or unknown, if any. */
  readonly fallback: AnyClass | undefined;
  /** The class of each name, which comes from the input: the first one listed. */
  readonly classes: ReadonlyMap<unknown, AnyClass>;
  /** The names of each class, in the order of the list. */
  readonly names: ReadonlyMap<AnyClass, readonly (string | number)[]>;
}

/** Indexes the classes of a discriminator by name, and their names by class. */
function toSubtypes(property: string, list: Subtypes['list'], fallback: AnyClass | undefined): Subtypes {
  const classes = new Map<unknown, AnyClass>();
  const names = new Map<AnyClass, (string | number)[]>();
  for (const { name, value } of list) {
    if (!classes.has(name)) classes.set(name, value);
    getOrCreate(names, value, () => []).push(name);
  }
  return { property, list, fallback, classes, names };
}

/**
 * Checks the list of a discriminator, and copies it: a later change of it has no effect.
 *
 * @param discriminator - How the errors name the discriminator.
 * @param subTypes - The option: the list, or a function that returns it.
 */
function readList(discriminator: string, subTypes: DiscriminatorDescriptor['subTypes']): Subtypes['list'] {
  const isFunction = typeof subTypes === 'function';
  const given: unknown = isFunction ? subTypes() : subTypes;
  if (!Array.isArray(given)) {
    throw new TypeError(`${discriminator} takes a list of subtypes, or a function that returns one.`);
  }
  return given.map((item: unknown, index) => {
    const { name, value }: AnyObject = isObject(item) ? item : {};
    const isName = typeof name === 'string' || typeof name === 'number';
    if (typeof value !== 'function') {
      const shown = isName ? JSON.stringify(name) : `item ${String(index)}`;
      const advice = isFunction
        ? 'its subTypes function gives none for it, so check the import of the class.'
        : 'with circular imports, give subTypes as a function.';
      throw new TypeError(`${discriminator} has a subtype without a class, ${shown}: ${advice}`);
    }
    if (!isName) {
      throw new TypeError(
        `${discriminator} has a subtype without a name, ${value.name}: give it a string or a number.`,
      );
    }
    return { name, value: value as DiscriminatorSubType['value'] };
  });
}

/** What each discriminator said when it was first used, by the object that declares it. */
const resolved = new WeakMap<DiscriminatorDescriptor, Subtypes>();

/**
 * The classes of a discriminator. Its functions are called at the first use, when the modules that import each other
 * have loaded, and never again; when they throw or give no classes, nothing is kept.
 *
 * @param descriptor - The options of `@Discriminator`, or the discriminator of a `@Type`.
 * @param place - Where it is declared, which the errors name.
 */
export function getSubtypes(descriptor: DiscriminatorDescriptor, place: DiscriminatorPlace): Subtypes {
  let subtypes = resolved.get(descriptor);
  if (subtypes === undefined) {
    const { property, subTypes, fallback: getFallback } = descriptor;
    const discriminator = describeDiscriminator(property, place);
    const list = readList(discriminator, subTypes);
    const fallback: unknown = getFallback?.();
    if (getFallback !== undefined && typeof fallback !== 'function') {
      throw new TypeError(`${discriminator} has a fallback that gives no class: check the import of the class.`);
    }
    subtypes = toSubtypes(property, list, fallback as AnyClass | undefined);
    resolved.set(descriptor, subtypes);
  }
  return subtypes;
}

/** The classes of a discriminator that pass a check, the fallback included. */
export function filterSubtypes(
  { property, list, fallback }: Subtypes,
  isIncluded: (cls: AnyClass) => boolean,
): Subtypes {
  return toSubtypes(
    property,
    list.filter(({ value }) => isIncluded(value)),
    fallback !== undefined && isIncluded(fallback) ? fallback : undefined,
  );
}
