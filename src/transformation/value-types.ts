import { TransformationType } from '../constants/transformation-type.constant.js';
import type { AnyClass, ClassTransformOptions, TypeHelpOptions } from '../interfaces/index.js';
import { type AnyObject, getDesignType, isObject, isPromise } from '../utils/index.js';
import { copyBuiltInValue, isCollectionClass, isDateOrURL } from './built-in-values.js';
import { type Discriminated, discriminate, hasDiscriminator } from './discriminators.js';
import type { Walk } from './object-writes.js';

/**
 * How to transform the value of a property: its class or discriminator, the class of the collection that holds it
 * (an array or a `Set`), whether it is a `Map`, and whether it is a record, whose values all have the class.
 */
export interface ValueType extends Discriminated {
  readonly collection: AnyClass | undefined;
  readonly isMap: boolean;
  readonly isRecord: boolean;
}

/**
 * Tells a value that a record property transforms as a record: an object, but not a collection, a promise, a date or
 * another built-in value, which are transformed as values without a type, for the validation to reject.
 */
export function isRecordSource(value: unknown): value is AnyObject {
  if (!isObject(value) || Array.isArray(value) || value instanceof Set || value instanceof Map) return false;
  return !isDateOrURL(value) && !isPromise(value) && copyBuiltInValue(value) === undefined;
}

/**
 * How to transform the value of a property without `@Type`: into the class that the target maps of the options give,
 * or with implicit conversion the declared type of the property. A declared `Array`, `Set` or `Map`, or a subclass
 * of `Array` or `Set`, gives the collection and leaves its elements as they are, since it does not say their class.
 */
function getUndecoratedType(
  type: TransformationType,
  options: ClassTransformOptions,
  cls: AnyClass,
  propertyName: string,
  isMap: boolean,
): ValueType {
  if (options.targetMaps) {
    let target: AnyClass | undefined;
    for (const map of options.targetMaps) {
      // Only the own keys of a map name a property: constructor or toString would read the members of Object.prototype.
      const named = map.target === cls && Object.hasOwn(map.properties, propertyName);
      if (named && map.properties[propertyName]) target = map.properties[propertyName];
    }
    return { type: target, collection: undefined, isMap, isRecord: false };
  }
  if (options.enableImplicitConversion && type === TransformationType.PLAIN_TO_CLASS) {
    // Metadata defined by hand can hold null, which the array path would take for the metadata of @Type.
    const designType = getDesignType(cls.prototype as object, propertyName) ?? undefined;
    if (designType === Map) return { type: undefined, collection: undefined, isMap: true, isRecord: false };
    if (isCollectionClass(designType)) return { type: undefined, collection: designType, isMap, isRecord: false };
    return { type: designType, collection: undefined, isMap, isRecord: false };
  }
  return { type: undefined, collection: undefined, isMap, isRecord: false };
}

/**
 * How to transform the value of a property.
 *
 * @param type - The direction of the transformation.
 * @param options - The options of the transformation.
 * @param walk - The object that holds the property.
 * @param propertyName - The name of the property in the class.
 * @param subValue - The value of the property.
 */
export function getValueType(
  type: TransformationType,
  options: ClassTransformOptions,
  { value, newValue, cls, metadata }: Walk,
  propertyName: string,
  subValue: unknown,
): ValueType {
  const valueIsMap = subValue instanceof Map;
  if (cls === undefined) return { type: undefined, collection: undefined, isMap: valueIsMap, isRecord: false };
  const typeMetadata = metadata?.types.get(propertyName);
  if (!typeMetadata) return getUndecoratedType(type, options, cls, propertyName, valueIsMap);

  const typeHelp: TypeHelpOptions = { newObject: newValue, object: value, property: propertyName };
  const newType = typeMetadata.typeFunction(typeHelp);
  const collection = typeMetadata.reflectedType;
  // Only the option makes a record: TypeScript records Object as the type of interfaces and unions too.
  const isRecord = typeMetadata.options.collection === Object;
  const mapValue = valueIsMap || collection === Map;
  if (!hasDiscriminator(typeMetadata)) return { type: newType, collection, isMap: mapValue, isRecord };
  // An array, a Set, a Map or a record takes the metadata, which gives the class of each element or value; so does a
  // promise, whose value is discriminated once it resolves.
  if (isRecord || mapValue || Array.isArray(subValue) || subValue instanceof Set || isPromise(subValue)) {
    return { type: typeMetadata, collection, isMap: mapValue, isRecord };
  }
  return { ...discriminate(type, typeMetadata, subValue, newType), collection, isMap: mapValue, isRecord };
}
