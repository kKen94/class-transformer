import { DEFAULT_MAX_DEPTH } from '../constants/default-options.constant.js';
import { TransformationType } from '../constants/transformation-type.constant.js';
import type { AnyClass, ClassTransformOptions, TypeMetadata } from '../interfaces/index.js';
import { type AnyObject, getDesignType, isObject, isPromise } from '../utils/index.js';
import { isBuiltInValue, isCollection, isCollectionClass, isDateOrURL } from './built-in-values.js';
import type { Walk } from './object-writes.js';
import { TypeHelp } from './type-help.js';

/** A class that a place names for its values, or `BigInt`, which is no constructor, for the `bigint` values. */
type NamedClass = AnyClass | BigIntConstructor;

/** The `@Type` of a property that has a discriminator. */
type DiscriminatedType = TypeMetadata & {
  readonly options: { readonly discriminator: NonNullable<TypeMetadata['options']['discriminator']> };
};

function hasDiscriminator(metadata: TypeMetadata): metadata is DiscriminatedType {
  return metadata.options.discriminator !== undefined;
}

/**
 * What the place of a value says of it: a property, or the elements of its collection, which all have one description.
 */
export interface ValueType {
  /** The class that the place names for every value; undefined when it names none. */
  readonly type: NamedClass | undefined;
  /** Asks the type function for the class of one value: set only when its first answer read the value. */
  readonly typeOf: ((value: unknown) => NamedClass | undefined) | undefined;
  /** The `@Type` of the property when it has a discriminator, which comes before the one of a class. */
  readonly discriminator: DiscriminatedType | undefined;
  /** The option of the `@Type` of the property, when given, which comes before the one of a class. */
  readonly keepDiscriminatorProperty: boolean | undefined;
  /** The class of the collection that an array or a `Set` becomes, if any. */
  readonly collection: NamedClass | undefined;
  /** Whether a plain object holds the entries of a `Map`. */
  readonly isMap: boolean;
  /** Whether a plain object is a record, whose values all have the type. */
  readonly isRecord: boolean;
}

/** What a place says that names one class for every value, or none, and no discriminator. */
function typeOnly(type: NamedClass | undefined, collection?: AnyClass, isMap = false): ValueType {
  return {
    type,
    typeOf: undefined,
    discriminator: undefined,
    keepDiscriminatorProperty: undefined,
    collection,
    isMap,
    isRecord: false,
  };
}

/** What a place that names no class says of a value. */
export const NO_TYPE: ValueType = typeOnly(undefined);

/**
 * The class that a place names. `Object`, the class of data without a class, names none, and neither does `Symbol`,
 * which no value converts to: TypeScript records it as the declared type of a `symbol`.
 */
function namedClass(type: unknown): NamedClass | undefined {
  return typeof type === 'function' && type !== Object && type !== Symbol ? (type as NamedClass) : undefined;
}

/** What the place of a value given to the transformation says of it: the class given with it, if any. */
export function getGivenType(cls: NamedClass | undefined): ValueType {
  const type = namedClass(cls);
  return type === undefined ? NO_TYPE : typeOnly(type);
}

/** What a place says of the elements of its collection: the same, but for the collection. */
export function getElementType(valueType: ValueType): ValueType {
  const { collection, isMap, isRecord } = valueType;
  if (collection === undefined && !isMap && !isRecord) return valueType;
  return { ...valueType, collection: undefined, isMap: false, isRecord: false };
}

/**
 * Tells a value that a record property transforms as a record: an object, but not a collection, a promise, a date or
 * another built-in value, which are transformed as values without a type, for the validation to reject.
 */
export function isRecordSource(value: unknown): value is AnyObject {
  if (!isObject(value) || isCollection(value)) return false;
  return !isDateOrURL(value) && !isPromise(value) && !isBuiltInValue(value);
}

/**
 * What a property without `@Type` says of its value: the class that the target maps of the options give, or with
 * implicit conversion the declared type of the property. A declared `Array`, `Set` or `Map`, or a subclass of `Array`
 * or `Set`, gives the collection and leaves its elements as they are, since it does not say their class.
 */
function getUndecoratedType(
  type: TransformationType,
  options: ClassTransformOptions,
  cls: AnyClass,
  propertyName: string,
): ValueType {
  if (options.targetMaps) {
    let target: NamedClass | undefined;
    for (const map of options.targetMaps) {
      // Only the own keys of a map name a property: constructor or toString would read the members of Object.prototype.
      const named = map.target === cls && Object.hasOwn(map.properties, propertyName);
      if (named && map.properties[propertyName]) target = map.properties[propertyName];
    }
    return getGivenType(target);
  }
  if (options.enableImplicitConversion && type === TransformationType.PLAIN_TO_CLASS) {
    const designType = getDesignType(cls.prototype as object, propertyName);
    if (designType === Map) return typeOnly(undefined, undefined, true);
    if (isCollectionClass(designType)) return typeOnly(undefined, designType);
    return getGivenType(designType);
  }
  return NO_TYPE;
}

/** Asks a type function that read the value that it was shown for the class of any other value. */
function askForEach(
  typeFunction: TypeMetadata['typeFunction'],
  { value: shown, newObject, object, property, context }: TypeHelp,
  type: NamedClass | undefined,
): (value: unknown) => NamedClass | undefined {
  return value =>
    Object.is(value, shown)
      ? type
      : namedClass(typeFunction(new TypeHelp(value, 0, newObject, object, property, context)));
}

/**
 * Asks the type function of a property for its value. When it answers without reading the value, the answer holds for
 * the whole property; else for the element that it was shown, and it is asked again for the others. A collection
 * without an element to show is asked about too, since the class may be the one of the collection, such as `Buffer`;
 * but what the function makes of an undefined value then says nothing.
 *
 * @param value - The value of the property.
 * @param levels - How many levels of collections to look into for the element to show; 0 to show the value itself.
 * @param context - The `context` option.
 */
function askType(
  { typeFunction, propertyName }: TypeMetadata,
  { value: object, newValue }: Walk,
  value: unknown,
  levels: number,
  context: unknown,
): Pick<ValueType, 'type' | 'typeOf'> {
  const help = new TypeHelp(value, levels, newValue, object, propertyName, context);
  let type: NamedClass | undefined;
  try {
    type = namedClass(typeFunction(help));
  } catch (error) {
    if (!TypeHelp.isValueRead(help) || help.value !== undefined) throw error;
  }
  if (!TypeHelp.isValueRead(help)) return { type, typeOf: undefined };
  return { type: undefined, typeOf: askForEach(typeFunction, help, type) };
}

/**
 * What a property says of its value.
 *
 * @param type - The direction of the transformation.
 * @param options - The options of the transformation.
 * @param walk - The object that holds the property.
 * @param propertyName - The name of the property in the class.
 * @param value - The value of the property; transforming to a plain object, what the `@Transform` functions made of it.
 * @param isMapHeld - Whether the object holds a `Map`, which a `@Transform` function may have turned into an object.
 */
export function getValueType(
  type: TransformationType,
  options: ClassTransformOptions,
  walk: Walk,
  propertyName: string,
  value: unknown,
  isMapHeld: boolean,
): ValueType {
  const { view } = walk;
  if (view === undefined || value == null) return NO_TYPE;
  const metadata = view.types.get(propertyName);
  if (metadata === undefined) return getUndecoratedType(type, options, view.target, propertyName);

  const { collection: collectionOption, keepDiscriminatorProperty } = metadata.options;
  const discriminator = hasDiscriminator(metadata) ? metadata : undefined;
  const collection = metadata.reflectedType;
  const isMap = isMapHeld || collection === Map;
  // Only the option makes a record: TypeScript records Object as the type of interfaces and unions too.
  const isRecord = collectionOption === Object;
  // A discriminator names the classes: the type function is not asked.
  const holdsElements = isCollection(value) || ((isMap || isRecord) && isObject(value));
  const levels = holdsElements ? (options.maxDepth ?? DEFAULT_MAX_DEPTH) : 0;
  const { type: named, typeOf } =
    discriminator === undefined ? askType(metadata, walk, value, levels, options.context) : NO_TYPE;
  return { type: named, typeOf, discriminator, keepDiscriminatorProperty, collection, isMap, isRecord };
}
