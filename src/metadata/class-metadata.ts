import { TransformationType } from '../constants/transformation-type.constant.js';
import type {
  AnyClass,
  DecoratorEntry,
  ExcludeMetadata,
  ExposeMetadata,
  ExposeOptions,
  PropertyMetadata,
  TransformMetadata,
  TypeMetadata,
} from '../interfaces/index.js';
import { sharedData } from './shared-data.js';
import { getOwnEntries, hasOwnMetadata } from './standard-metadata.js';

/**
 * Tells whether the metadata of `@Expose`, `@Exclude` or `@Transform` applies to a transformation: their
 * `toClassOnly` and `toPlainOnly` options limit them to one direction.
 */
function appliesTo(
  options: { toClassOnly?: boolean; toPlainOnly?: boolean },
  transformationType: TransformationType,
): boolean {
  const { toClassOnly, toPlainOnly } = options;
  if (toClassOnly === true && toPlainOnly === true) return true;
  if (toClassOnly === true) return transformationType !== TransformationType.CLASS_TO_PLAIN;
  if (toPlainOnly === true) return transformationType === TransformationType.CLASS_TO_PLAIN;
  return true;
}

/** Tells the `@Expose` of a property at a path. */
function hasPath(metadata: PropertyMetadata<ExposeMetadata>): metadata is PathExpose {
  return metadata.options.path !== undefined;
}

/**
 * The name that `@Expose` gives a property in plain objects: its name option, or else the name of the property.
 */
export function exposedName(metadata: PropertyMetadata<ExposeMetadata>): string {
  // eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing -- An empty name means no name, as in 0.5.
  return metadata.options.name || metadata.propertyName;
}

/**
 * The metadata a class gives itself: the records of the shared data, then the ones of its decorator entries.
 */
interface OwnMetadata {
  readonly types: ReadonlyMap<string, TypeMetadata>;
  readonly transforms: ReadonlyMap<string, readonly TransformMetadata[]>;
  readonly exposes: ReadonlyMap<string | undefined, ExposeMetadata>;
  readonly excludes: ReadonlyMap<string | undefined, ExcludeMetadata>;
}

/**
 * The `@Expose` of a property that sits at a path of nested objects in plain objects.
 */
export type PathExpose = PropertyMetadata<ExposeMetadata> & {
  readonly options: ExposeOptions & { readonly path: readonly [string, string, ...string[]] };
};

/**
 * The metadata of a class that applies in one direction of the transformation.
 */
export interface DirectionMetadata {
  /** `@Expose` by property, the one of the class or else of its nearest ancestor. */
  readonly exposes: ReadonlyMap<string, PropertyMetadata<ExposeMetadata>>;
  /**
   * `@Expose` by the name it gives its property in plain objects. A property at a path has no such name: it is in
   * `paths` instead.
   */
  readonly exposesByName: ReadonlyMap<string, PropertyMetadata<ExposeMetadata>>;
  /**
   * The `@Expose` of the properties at a path, transforming to a class or to a plain object; `instanceToInstance`
   * ignores the paths.
   */
  readonly paths: readonly PathExpose[];
  /** The excluded properties. */
  readonly excluded: ReadonlySet<string>;
  /** The exposed properties of the class and of its ancestors, the ones of the ancestors first. */
  readonly exposedProperties: readonly string[];
  /** The excluded properties of the class and of its ancestors, the ones of the ancestors first. */
  readonly excludedProperties: readonly string[];
  /** `@Transform` by property, in the order to apply it. */
  readonly transforms: ReadonlyMap<string, readonly TransformMetadata[]>;
}

const EMPTY_MAP: ReadonlyMap<never, never> = new Map<never, never>();
const EMPTY_OWN: OwnMetadata = { types: EMPTY_MAP, transforms: EMPTY_MAP, exposes: EMPTY_MAP, excludes: EMPTY_MAP };

/** The value of a key of a map, which `create` makes and the map keeps when it has none. */
export function getOrCreate<K, V>(map: Map<K, V>, key: K, create: () => NoInfer<V>): V {
  let value = map.get(key);
  if (value === undefined) {
    value = create();
    map.set(key, value);
  }
  return value;
}

/** The records of the decorator entries of a class. */
function recordsOf(target: AnyClass, entries: readonly DecoratorEntry[]): OwnMetadata {
  const types = new Map<string, TypeMetadata>();
  const transforms = new Map<string, TransformMetadata[]>();
  const exposes = new Map<string | undefined, ExposeMetadata>();
  const excludes = new Map<string | undefined, ExcludeMetadata>();
  for (const entry of entries) {
    switch (entry.kind) {
      case 'type':
        types.set(entry.metadata.propertyName, { ...entry.metadata, target });
        break;
      case 'transform':
        getOrCreate(transforms, entry.metadata.propertyName, () => []).push({ ...entry.metadata, target });
        break;
      case 'expose':
        exposes.set(entry.metadata.propertyName, { ...entry.metadata, target });
        break;
      case 'exclude':
        excludes.set(entry.metadata.propertyName, { ...entry.metadata, target });
        break;
    }
  }
  return { types, transforms, exposes, excludes };
}

/** The later records of a property replace the earlier ones. */
function merge<K, V>(first: ReadonlyMap<K, V> | undefined, second: ReadonlyMap<K, V>): ReadonlyMap<K, V> {
  if (second.size === 0) return first ?? EMPTY_MAP;
  if (first === undefined || first.size === 0) return second;
  const merged = new Map(first);
  for (const [key, value] of second) merged.set(key, value);
  return merged;
}

/** The later lists of a property follow the earlier ones. */
function mergeLists<K, V>(
  first: ReadonlyMap<K, readonly V[]> | undefined,
  second: ReadonlyMap<K, readonly V[]>,
): ReadonlyMap<K, readonly V[]> {
  if (second.size === 0) return first ?? EMPTY_MAP;
  if (first === undefined || first.size === 0) return second;
  const merged = new Map(first);
  for (const [key, list] of second) merged.set(key, [...(first.get(key) ?? []), ...list]);
  return merged;
}

/** What this copy has found so far, which the shared data changing or `clear()` makes it forget. */
let revision = -1;
let found = new WeakMap<AnyClass, ClassMetadata>();
/** The class and its ancestors, the nearest first, by class: the chain of a class never changes. */
let chains = new WeakMap<AnyClass, readonly AnyClass[]>();
/** The records of the decorator entries, by class: the entries of a class never change once it has them. */
let entryRecords = new WeakMap<AnyClass, OwnMetadata>();

/** The metadata a class gives itself. */
function getOwnMetadata(target: AnyClass): OwnMetadata {
  let records = entryRecords.get(target);
  if (records === undefined) {
    const entries = getOwnEntries(target);
    // Without metadata of its own, the class may still be in the middle of its definition: look again next time.
    records = entries === undefined ? EMPTY_OWN : recordsOf(target, entries);
    if (entries !== undefined) entryRecords.set(target, records);
  }
  return {
    types: merge(sharedData.types.get(target), records.types),
    transforms: mergeLists(sharedData.transforms.get(target), records.transforms),
    exposes: merge(sharedData.exposes.get(target), records.exposes),
    excludes: merge(sharedData.excludes.get(target), records.excludes),
  };
}

/** The strategy that `@Expose()` or `@Exclude()` on a class itself sets: 'none' with both, undefined without them. */
function ownStrategy(metadata: OwnMetadata): ClassMetadata['strategy'] | undefined {
  const exclude = metadata.excludes.get(undefined) !== undefined;
  const expose = metadata.exposes.get(undefined) !== undefined;
  if (exclude === expose) return exclude ? 'none' : undefined;
  return exclude ? 'excludeAll' : 'exposeAll';
}

/** The class and its ancestors, the nearest first. */
function getChain(target: AnyClass): readonly AnyClass[] {
  let chain = chains.get(target);
  if (chain === undefined) {
    const classes = [target];
    for (
      let base: unknown = Object.getPrototypeOf(target);
      typeof base === 'function' && base.prototype !== undefined;
      base = Object.getPrototypeOf(base)
    ) {
      classes.push(base as AnyClass);
    }
    chain = classes;
    chains.set(target, chain);
  }
  return chain;
}

/** The records of each property, from the class or else from its nearest ancestor that has one. */
function nearest<V>(
  own: readonly OwnMetadata[],
  pick: (metadata: OwnMetadata) => ReadonlyMap<string | undefined, V>,
): ReadonlyMap<string, V> {
  const records = new Map<string, V>();
  for (const metadata of [...own].reverse()) {
    for (const [name, record] of pick(metadata)) if (name !== undefined) records.set(name, record);
  }
  return records;
}

/** The records of the properties of the class and of its ancestors: the ones of the ancestors, nearest first, then
 * the ones of the class. */
function propertyRecords<T extends { propertyName: string | undefined }>(
  own: readonly OwnMetadata[],
  pick: (metadata: OwnMetadata) => ReadonlyMap<string | undefined, T>,
): readonly PropertyMetadata<T>[] {
  const [first = EMPTY_OWN, ...ancestors] = own;
  return [...ancestors, first].flatMap(metadata =>
    [...pick(metadata).values()].filter((record): record is PropertyMetadata<T> => record.propertyName !== undefined),
  );
}

/** `@Transform` by property, in the order to apply it: the one of the ancestors first, and the decorators of a class
 * from top to bottom. Decorators run from bottom to top, so each list is the reverse of the records. */
function transformsOf(own: readonly OwnMetadata[]): ReadonlyMap<string, readonly TransformMetadata[]> {
  const lists = new Map<string, TransformMetadata[]>();
  for (const metadata of own) {
    for (const [name, list] of metadata.transforms) getOrCreate(lists, name, () => []).push(...list);
  }
  for (const list of lists.values()) list.reverse();
  return lists;
}

/**
 * What the decorators of a class and of its ancestors say, resolved once: each copy of the library keeps it until the
 * shared data changes.
 */
export class ClassMetadata {
  /** The classes of the chain that had no decorator metadata of their own: they may be in the middle of their
   * definition, and get it later. */
  readonly pending: readonly AnyClass[];
  /**
   * The strategy that `@Expose()` or `@Exclude()` on the class itself sets, or without them the one of its nearest
   * ancestor that has one of them; 'none' with both, and when no class of the chain has them.
   */
  readonly strategy: 'excludeAll' | 'exposeAll' | 'none';
  /** `@Type` by property. */
  readonly types: ReadonlyMap<string, TypeMetadata>;
  /** `@Expose` by property, whatever its direction. */
  readonly exposes: ReadonlyMap<string, ExposeMetadata>;
  /** `@Exclude` by property, whatever its direction. */
  readonly excludes: ReadonlyMap<string, ExcludeMetadata>;
  /** `@Expose` on the properties of the class and of its ancestors, the ones of the ancestors first. */
  readonly exposed: readonly PropertyMetadata<ExposeMetadata>[];
  /** `@Exclude` on the properties of the class and of its ancestors, the ones of the ancestors first. */
  readonly excluded: readonly PropertyMetadata<ExcludeMetadata>[];
  /** `@Transform` by property, in the order to apply it, whatever its direction. */
  readonly transforms: ReadonlyMap<string, readonly TransformMetadata[]>;
  /** Whether an `@Expose` of the class places a property at a path. */
  readonly hasPaths: boolean;
  readonly #target: AnyClass;
  /** The metadata of each direction, by the value of its `TransformationType`, resolved when first asked for. */
  readonly #directions: (DirectionMetadata | undefined)[] = [];
  #properties: ReadonlySet<string> | undefined;

  constructor(target: AnyClass, chain: readonly AnyClass[]) {
    this.#target = target;
    this.pending = chain.filter(cls => !hasOwnMetadata(cls));
    const own = chain.map(getOwnMetadata);
    this.strategy = own.map(ownStrategy).find(strategy => strategy !== undefined) ?? 'none';
    this.types = nearest(own, metadata => metadata.types);
    this.exposes = nearest(own, metadata => metadata.exposes);
    this.excludes = nearest(own, metadata => metadata.excludes);
    this.exposed = propertyRecords(own, metadata => metadata.exposes);
    this.excluded = propertyRecords(own, metadata => metadata.excludes);
    this.transforms = transformsOf(own);
    this.hasPaths = [...this.exposes.values()].some(metadata => metadata.options.path !== undefined);
  }

  /** The properties that the decorators of this library name, on the class and on its ancestors. */
  get properties(): ReadonlySet<string> {
    return (this.#properties ??= new Set([
      ...this.types.keys(),
      ...this.exposes.keys(),
      ...this.excludes.keys(),
      ...this.transforms.keys(),
    ]));
  }

  /** The metadata that applies in one direction. */
  direction(type: TransformationType): DirectionMetadata {
    return (this.#directions[type] ??= this.#resolve(type));
  }

  #resolve(type: TransformationType): DirectionMetadata {
    const applying = this.exposed.filter(metadata => appliesTo(metadata.options, type));
    // When a class and its ancestors expose one property, the metadata of the class wins, then the nearest ancestor's.
    const exposes = new Map<string, PropertyMetadata<ExposeMetadata>>();
    for (const metadata of applying) {
      if (!exposes.has(metadata.propertyName) || metadata.target === this.#target) {
        exposes.set(metadata.propertyName, metadata);
      }
    }
    const exposesByName = new Map<string, PropertyMetadata<ExposeMetadata>>();
    const paths: PathExpose[] = [];
    for (const metadata of exposes.values()) {
      if (hasPath(metadata) && type !== TransformationType.CLASS_TO_CLASS) paths.push(metadata);
      else if (!exposesByName.has(exposedName(metadata))) exposesByName.set(exposedName(metadata), metadata);
    }
    const excludedProperties = this.excluded
      .filter(metadata => appliesTo(metadata.options, type))
      .map(metadata => metadata.propertyName);
    const transforms = new Map<string, readonly TransformMetadata[]>();
    for (const [name, list] of this.transforms) {
      const applied = list.filter(metadata => appliesTo(metadata.options, type));
      if (applied.length > 0) transforms.set(name, applied);
    }
    return {
      exposes,
      exposesByName,
      paths,
      excluded: new Set(excludedProperties),
      exposedProperties: applying.map(metadata => metadata.propertyName),
      excludedProperties,
      transforms,
    };
  }
}

/** What a value that is not a class has: no metadata. */
const NO_METADATA = new ClassMetadata(Object, []);

/**
 * The metadata of a class, as this copy of the library resolved it. A class looked up while it or an ancestor had no
 * decorator metadata of its own is looked up again once it has some, without allocating meanwhile.
 */
export function getClassMetadata(target: AnyClass): ClassMetadata {
  // Libraries that read the metadata, such as the JSON Schema generator of @kken94/class-validator/json-schema, may
  // pass values that are not classes: they get what a class without decorators gets.
  if (typeof target !== 'function') return NO_METADATA;
  if (revision !== sharedData.revision) {
    found = new WeakMap();
    revision = sharedData.revision;
  }
  let metadata = found.get(target);
  if (metadata === undefined || metadata.pending.some(hasOwnMetadata)) {
    metadata = new ClassMetadata(target, getChain(target));
    found.set(target, metadata);
  }
  return metadata;
}

/**
 * Forgets what this copy found. The shared data counts its changes, so the other copies forget theirs too.
 */
export function forgetClassMetadata(): void {
  found = new WeakMap();
  chains = new WeakMap();
  entryRecords = new WeakMap();
}
