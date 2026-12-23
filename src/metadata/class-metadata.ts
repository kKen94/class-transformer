import { TransformationType } from '../constants/transformation-type.constant.js';
import type {
  AnyClass,
  ClassTransformOptions,
  DiscriminatorMetadata,
  ExcludeMetadata,
  ExposeMetadata,
  PropertyMetadata,
  ScopeOptions,
  TransformMetadata,
  TypeMetadata,
} from '../interfaces/index.js';
import { isOrExtends } from '../utils/index.js';
import { type ClassDecorators, type ClassStrategy, type ClassView, createClassView, isInScope } from './class-view.js';
import { getEntries, hasOwnMetadata } from './decorator-entries.js';
import { sharedData } from './shared-data.js';
import { type DiscriminatorPlace, filterSubtypes, getSubtypes, type Subtypes } from './subtypes.js';
import { getValidatedProperties } from './validation-data.js';

/** The decorators of a class itself, not of its ancestors, by kind, each list from the bottom one to the top one. */
interface OwnDecorators {
  readonly types: TypeMetadata[];
  readonly exposes: ExposeMetadata[];
  readonly excludes: ExcludeMetadata[];
  readonly transforms: TransformMetadata[];
  readonly discriminators: DiscriminatorMetadata[];
}

/** Sorts out the entries of a class. */
function getOwnDecorators(target: AnyClass): OwnDecorators {
  const own: OwnDecorators = { types: [], exposes: [], excludes: [], transforms: [], discriminators: [] };
  for (const entry of getEntries(target)) {
    switch (entry.kind) {
      case 'type':
        own.types.push({ ...entry.metadata, target });
        break;
      case 'expose':
        own.exposes.push({ ...entry.metadata, target });
        break;
      case 'exclude':
        own.excludes.push({ ...entry.metadata, target });
        break;
      case 'transform':
        own.transforms.push({ ...entry.metadata, target });
        break;
      case 'discriminator':
        own.discriminators.push({ ...entry.metadata, target });
        break;
    }
  }
  return own;
}

/** Tells a decorator on a property from one on the class itself. */
function isOnProperty<T extends ExposeMetadata | ExcludeMetadata>(metadata: T): metadata is PropertyMetadata<T> {
  return metadata.propertyName !== undefined;
}

/** The strategies that the `@Expose()` and the `@Exclude()` on a class itself give it. */
function getStrategies({ exposes, excludes }: OwnDecorators): ClassStrategy[] {
  const onClass = (decorators: (ExposeMetadata | ExcludeMetadata)[], strategy: ClassStrategy['strategy']) =>
    decorators
      .filter(metadata => !isOnProperty(metadata))
      .map(({ target, options }) => ({ target, options, strategy }));
  return [...onClass(exposes, 'exposeAll'), ...onClass(excludes, 'excludeAll')];
}

/**
 * The decorators of a class and of its ancestors.
 *
 * @param target - The class.
 * @param classes - The decorators of the class itself first, then those of its ancestors, the nearest first.
 * @param validated - The properties with rules of class-validator, for each class that has some.
 */
function getDecorators(
  target: AnyClass,
  classes: readonly OwnDecorators[],
  validated: readonly string[][],
): ClassDecorators {
  const ancestorsFirst = [...classes.slice(1), ...classes.slice(0, 1)];
  const exposes = ancestorsFirst.flatMap(own => own.exposes.filter(isOnProperty));
  const excludes = ancestorsFirst.flatMap(own => own.excludes.filter(isOnProperty));
  // The last @Type of a property counts: the top one of the class, which comes after its ancestors, farthest first.
  const types = [...classes].reverse().flatMap(own => own.types);
  const transforms = classes.flatMap(own => own.transforms).reverse();
  const all = [...exposes, ...excludes, ...types, ...transforms];
  return {
    target,
    types: new Map(types.map(type => [type.propertyName, type])),
    exposes,
    excludes,
    transforms,
    strategies: classes.flatMap(getStrategies),
    properties: new Set([...all.map(({ propertyName }) => propertyName), ...validated.flat()]),
    isValidated: validated.length > 0,
  };
}

/**
 * The `@Discriminator` of a class or of its ancestors. A hierarchy takes one: two would name two classes for a value.
 */
function getDiscriminator(classes: readonly OwnDecorators[]): DiscriminatorMetadata | undefined {
  const [first, second] = classes.flatMap(own => own.discriminators);
  if (first === undefined || second === undefined) return first;
  const { name } = first.target;
  const found =
    first.target === second.target
      ? `${name} has @Discriminator() twice`
      : `${name} and ${second.target.name} both have @Discriminator()`;
  throw new TypeError(`${found}: a class hierarchy takes one, on the class that the others extend.`);
}

/**
 * A discriminator, as it applies to an object: that of a hierarchy of classes, or that of the `@Type` of a property.
 */
export interface Discriminating {
  /** The class that has the `@Discriminator`; undefined for the discriminator of a `@Type`. */
  readonly holder: AnyClass | undefined;
  /** Where it is declared. */
  readonly place: DiscriminatorPlace;
  /** Whether the instances keep the property that names their class. */
  readonly keepsProperty: boolean;
  /** Every class that it lists. */
  readonly all: Subtypes;
  /** What `plainToInstance` accepts: of the hierarchy of a class, the class asked for and those that extend it. */
  readonly accepted: Subtypes;
}

/** How many views a class keeps for a direction: enough for the groups of the users that a server answers in turn. */
const MAX_VIEWS = 8;

/** A view, with the decorators limited to groups or versions that applied when it was made. */
interface KeptView {
  readonly applied: readonly boolean[];
  readonly view: ClassView;
}

/**
 * What the decorators of a class and of its ancestors say, resolved once: each copy of the library keeps it until the
 * shared data changes.
 */
export class ClassMetadata {
  /**
   * The classes of the chain that had no decorator metadata of their own: they may be in the middle of their
   * definition, and get it later.
   */
  readonly pending: readonly AnyClass[];
  /**
   * Whether the class or an ancestor has a decorator of this library, or a rule of class-validator: the classes with
   * neither, such as those of other libraries, are not for the transformations to take apart.
   */
  readonly isDecorated: boolean;
  readonly #decorators: ClassDecorators;
  /** The `@Discriminator` of the class or of the ancestor that has it. */
  readonly #discriminatorMetadata: DiscriminatorMetadata | undefined;
  #discriminator: Discriminating | undefined;
  /** The groups and versions of the decorators that have any. */
  readonly #scopes: readonly ScopeOptions[];
  /** The last views made for each pair of directions, without `ignoreDecorators` and with it. */
  readonly #views: KeptView[][] = [];

  constructor(target: AnyClass, chain: readonly AnyClass[]) {
    this.pending = chain.filter(cls => !hasOwnMetadata(cls));
    const classes = chain.map(getOwnDecorators);
    const hasDecorators = classes.some(own => Object.values(own).some((list: unknown[]) => list.length > 0));
    const validated = chain.map(getValidatedProperties).filter(properties => properties !== undefined);
    this.isDecorated = hasDecorators || validated.length > 0;
    this.#decorators = getDecorators(target, classes, validated);
    this.#discriminatorMetadata = getDiscriminator(classes);
    const { exposes, excludes, transforms, strategies } = this.#decorators;
    this.#scopes = [...exposes, ...excludes, ...transforms, ...strategies]
      .map(({ options }) => options)
      .filter(({ groups, since, until }) => groups !== undefined || since !== undefined || until !== undefined);
  }

  /** `@Expose` on the properties of the class and of its ancestors, those of the ancestors first. */
  get exposes(): readonly PropertyMetadata<ExposeMetadata>[] {
    return this.#decorators.exposes;
  }

  /** `@Type` by property: the top one of the class, or else of its nearest ancestor that has one. */
  get types(): ReadonlyMap<string, TypeMetadata> {
    return this.#decorators.types;
  }

  /**
   * The discriminator of the class or of the ancestor that has it. The first use calls the functions of its options,
   * and so does the next one when they failed.
   */
  get discriminator(): Discriminating | undefined {
    if (this.#discriminator === undefined && this.#discriminatorMetadata !== undefined) {
      const { target: holder, options } = this.#discriminatorMetadata;
      const all = getSubtypes(options, this.#discriminatorMetadata);
      this.#discriminator = {
        holder,
        place: this.#discriminatorMetadata,
        keepsProperty: options.keepDiscriminatorProperty === true,
        all,
        accepted: filterSubtypes(all, cls => isOrExtends(cls, this.#decorators.target)),
      };
    }
    return this.#discriminator;
  }

  /**
   * What the decorators say in a transformation. A view serves every transformation in whose groups and version the
   * same decorators apply, and only the last few are kept: groups may come from requests.
   *
   * @param type - The direction of the transformation.
   * @param options - The options of the transformation.
   */
  view(type: TransformationType, options: ClassTransformOptions): ClassView {
    // With direction: 'output', plainToInstance reads the names that instanceToPlain wrote.
    const readsOutput = type === TransformationType.PLAIN_TO_CLASS && options.direction === 'output';
    const names = readsOutput ? TransformationType.CLASS_TO_PLAIN : type;
    const index = (3 * names + type) * 2 + (options.ignoreDecorators ? 1 : 0);
    const views = (this.#views[index] ??= []);
    const kept = views.find(({ applied }) =>
      this.#scopes.every((scope, at) => isInScope(scope, options) === applied[at]),
    );
    if (kept !== undefined) return kept.view;
    const view = createClassView(this.#decorators, names, type, options);
    views.push({ applied: this.#scopes.map(scope => isInScope(scope, options)), view });
    if (views.length > MAX_VIEWS) views.shift();
    return view;
  }
}

/** The class and its ancestors, the nearest first: up to `Function.prototype`, which has no decorators. */
function getChain(target: AnyClass): readonly AnyClass[] {
  const chain = [target];
  for (
    let base: unknown = Object.getPrototypeOf(target);
    typeof base === 'function';
    base = Object.getPrototypeOf(base)
  ) {
    chain.push(base);
  }
  return chain;
}

/** What this copy has found so far, which it forgets when the shared data changes. */
let revision = 0;
let found = new WeakMap<AnyClass, ClassMetadata>();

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
