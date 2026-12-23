import { TransformationType } from '../constants/transformation-type.constant.js';
import type { AnyClass, ClassTransformOptions } from '../interfaces/index.js';
import { type ClassMetadata, type Discriminating, getClassMetadata } from '../metadata/class-metadata.js';
import type { ClassView } from '../metadata/class-view.js';
import { describeDiscriminator, getSubtypes } from '../metadata/subtypes.js';
import { type AnyObject, isOrExtends, readProperty } from '../utils/index.js';
import { NO_CLASS, type ObjectClass, type SubtypeName } from './object-writes.js';
import type { Position } from './position.js';
import type { ValueType } from './value-types.js';

/** What a transformation has read of a class. */
interface ReadClass {
  readonly cls: AnyClass;
  readonly metadata: ClassMetadata;
  view: ClassView | undefined;
}

/** The class itself, or else its nearest ancestor, that passes a check. */
export function findInChain(cls: AnyClass, isFound: (cls: AnyClass) => boolean): AnyClass | undefined {
  for (let current: unknown = cls; typeof current === 'function'; current = Object.getPrototypeOf(current)) {
    if (isFound(current)) return current;
  }
  return undefined;
}

/** The error of a class that a discriminator should list: a mistake of the program, whatever the values. */
function noSubtypeError({ all, place }: Discriminating, cls: AnyClass | undefined): TypeError {
  const discriminator = describeDiscriminator(all.property, place);
  return new TypeError(
    cls === undefined
      ? `${discriminator} has no subtypes: add the classes of its values to its subTypes.`
      : `${discriminator} has no subtype for the class ${cls.name}: add ${cls.name} to its subTypes.`,
  );
}

/**
 * Finds, for one transformation, the class whose decorators apply to each object, and reads what they say.
 */
export class ClassFinder {
  readonly #type: TransformationType;
  readonly #options: ClassTransformOptions;
  readonly #position: Position;
  /** The last class asked about: the elements of an array mostly have one class. */
  #last: ReadClass | undefined;

  constructor(type: TransformationType, options: ClassTransformOptions, position: Position) {
    this.#type = type;
    this.#options = options;
    this.#position = position;
  }

  /** What the decorators of a class say in this transformation. */
  viewOf(cls: AnyClass): ClassView {
    const last = this.#read(cls);
    return (last.view ??= last.metadata.view(this.#type, this.#options));
  }

  /**
   * Tells the classes that the transformation takes apart: those with a decorator of this library or a rule of
   * class-validator, on them or on an ancestor, and those that the target maps of the options speak of. The others,
   * such as those of other libraries, keep to themselves what their properties mean.
   */
  isDecorated(cls: AnyClass): boolean {
    return (
      this.#read(cls).metadata.isDecorated || this.#options.targetMaps?.some(({ target }) => target === cls) === true
    );
  }

  /**
   * Finds the class that applies to an object. Transforming to a class, it is the one that its place names, or else its
   * own; the other transformations keep the class of an instance of a subclass, within what the named class shows. A
   * discriminator, that of the `@Type` of the property or else that of the class, may then choose a subtype.
   *
   * @param value - The object.
   * @param own - The class that it is an instance of, if any.
   * @param named - The class that its place names, if any.
   * @param place - What its place says of it.
   */
  find(value: AnyObject, own: AnyClass | undefined, named: AnyClass | undefined, place: ValueType): ObjectClass {
    const toClass = this.#type === TransformationType.PLAIN_TO_CLASS;
    // Whether the object is an instance of what its place takes, and not data for a new one.
    const isInstance = own !== undefined && (named === undefined || isOrExtends(own, named));
    const cls = isInstance && !toClass ? own : (named ?? own);
    const discriminator = this.#discriminatorOf(cls, place);
    if (discriminator === undefined) {
      if (cls === undefined) return NO_CLASS;
      return this.#within(cls, named);
    }
    if (toClass) return this.#findForInput(value, own, named, discriminator);
    if (isInstance) return this.#findForInstance(own, named, discriminator);
    // Data, or an instance of a class that has nothing to do with the named one.
    const { classes, names, property } = discriminator.accepted;
    const subtype = classes.get(readProperty(value, property));
    if (subtype === undefined) return named === undefined ? NO_CLASS : this.#within(named);
    return this.#within(subtype, undefined, this.#nameOf(property, names.get(subtype)));
  }

  /** What the class of the copy of a date or a URL decides of its own properties. */
  ofCopy(cls: AnyClass, place: ValueType): ObjectClass {
    return { ...NO_CLASS, view: this.viewOf(cls), omittedKey: this.#omittedKey(this.#discriminatorOf(cls, place)) };
  }

  #read(cls: AnyClass): ReadClass {
    if (this.#last?.cls !== cls) this.#last = { cls, metadata: getClassMetadata(cls), view: undefined };
    return this.#last;
  }

  /** The discriminator of the place of an object, or else the one of the class that applies to it. */
  #discriminatorOf(
    cls: AnyClass | undefined,
    { discriminator: type, keepDiscriminatorProperty }: ValueType,
  ): Discriminating | undefined {
    if (type !== undefined) {
      const all = getSubtypes(type.options.discriminator, type);
      const keepsProperty = keepDiscriminatorProperty === true;
      return { holder: undefined, place: type, keepsProperty, all, accepted: all };
    }
    const ofClass = cls === undefined ? undefined : this.#read(cls).metadata.discriminator;
    if (ofClass === undefined || keepDiscriminatorProperty === undefined) return ofClass;
    return { ...ofClass, keepsProperty: keepDiscriminatorProperty };
  }

  /** Transforming to a class, an instance of the subtype that the object is, or names. */
  #findForInput(
    value: AnyObject,
    own: AnyClass | undefined,
    named: AnyClass | undefined,
    discriminator: Discriminating,
  ): ObjectClass {
    // An instance at a place that asks for no class keeps its own.
    const isKept = named === undefined && discriminator.holder !== undefined;
    const cls = isKept ? own : this.#findSubtype(value, own, named, discriminator);
    return { ...NO_CLASS, view: cls && this.viewOf(cls), omittedKey: this.#omittedKey(discriminator) };
  }

  /** Transforming to a class, the property of the plain object that a new instance goes without. */
  #omittedKey(discriminator: Discriminating | undefined): string | undefined {
    if (this.#type !== TransformationType.PLAIN_TO_CLASS || discriminator?.keepsProperty !== false) return undefined;
    return discriminator.all.property;
  }

  #findSubtype(
    value: AnyObject,
    own: AnyClass | undefined,
    named: AnyClass | undefined,
    discriminator: Discriminating,
  ): AnyClass {
    const { property, list, fallback, classes, names } = discriminator.accepted;
    if (list.length === 0 && fallback === undefined) throw noSubtypeError(discriminator, named);
    const name = readProperty(value, property);
    const found = (own && findInChain(own, cls => names.has(cls))) ?? classes.get(name);
    if (found !== undefined) return found;
    // Without a name there is no doubt when every subtype is the class asked for.
    if (named !== undefined && name === undefined && names.size === 1 && names.has(named)) return named;
    if (fallback !== undefined) return fallback;
    throw this.#position.unknownName(property, new Set(list.map(subtype => subtype.name)));
  }

  /**
   * Transforming to a plain object, or copying, an instance keeps its class. A subclass that the discriminator does not
   * list goes by the name of its nearest listed ancestor and, where its place names a class of the hierarchy, leaves out
   * what this ancestor does. A place that names a class above the hierarchy says nothing of its subtypes, which then
   * leave out what that class does.
   */
  #findForInstance(own: AnyClass, named: AnyClass | undefined, discriminator: Discriminating): ObjectClass {
    const { all, holder } = discriminator;
    const { property, names, fallback } = all;
    const listed = findInChain(own, cls => names.has(cls) || cls === fallback);
    if (listed === undefined && this.#type === TransformationType.CLASS_TO_PLAIN) {
      // An instance of the base class itself comes back as the fallback.
      if (own !== holder || fallback === undefined) throw noSubtypeError(discriminator, own);
    }
    const isOfPlace = named === undefined ? holder === undefined : holder !== undefined && isOrExtends(named, holder);
    const isLower = listed !== undefined && isOfPlace && (named === undefined || isOrExtends(listed, named));
    return this.#within(own, isLower ? listed : named, this.#nameOf(property, listed && names.get(listed)));
  }

  /**
   * What a class decides of the walk of an instance, which shows no more than an instance of another class would, when
   * there is one.
   */
  #within(cls: AnyClass, bound?: AnyClass, subtype?: SubtypeName): ObjectClass {
    // The class last, for the next element of an array, which mostly has the same one.
    const boundView = bound === undefined || bound === cls ? undefined : this.viewOf(bound);
    return { view: this.viewOf(cls), bound: boundView, omittedKey: undefined, subtype };
  }

  /** The name to write in the plain object of an instance; undefined when the transformation makes none. */
  #nameOf(property: string, names: SubtypeName['names'] = []): SubtypeName | undefined {
    return this.#type === TransformationType.CLASS_TO_PLAIN ? { property, names } : undefined;
  }
}
