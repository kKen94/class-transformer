import { TransformationType } from '../constants/transformation-type.constant.js';
import type { AnyClass, DiscriminatorDescriptor, TypeMetadata } from '../interfaces/index.js';
import { type AnyObject, classOf, isObject } from '../utils/object.util.js';

/**
 * The metadata of a `@Type` with a discriminator.
 */
export type DiscriminatedMetadata = TypeMetadata & {
  readonly options: { readonly discriminator: DiscriminatorDescriptor };
};

/**
 * The class to transform a value into, or the `@Type` metadata of an array, a `Set` or a record whose discriminator
 * chooses the class of each element.
 */
export type Target = AnyClass | DiscriminatedMetadata | undefined;

/**
 * What a discriminator asks for a value: the class to transform it into; transforming to a class, the discriminator
 * property to leave out of the new instance; transforming to a plain object, the property and the name of the subtype
 * to set on the result. The value itself is never changed.
 */
export interface Discriminated {
  readonly type: Target;
  readonly omittedKey?: string | undefined;
  readonly written?: DiscriminatorName | undefined;
}

/** The discriminator property, and the name of the subtype that it takes in plain objects. */
export interface DiscriminatorName {
  readonly property: string;
  readonly name: string | number;
}

/** Tells the metadata of a `@Type` with a discriminator. */
export function hasDiscriminator(metadata: TypeMetadata): metadata is DiscriminatedMetadata {
  return Boolean(metadata.options.discriminator?.property);
}

/**
 * Sets the name of its subtype on the result of an instance with a discriminator, transforming to a plain object: an
 * object, as the result of an object always is.
 */
export function writeDiscriminator(result: unknown, written: DiscriminatorName): unknown {
  (result as AnyObject)[written.property] = written.name;
  return result;
}

/** The name of the subtype of an instance, which must be among the subtypes of the discriminator. */
function getDiscriminatorName(discriminator: DiscriminatorDescriptor, value: AnyObject): string | number {
  const cls = classOf(value);
  const subType = discriminator.subTypes.find(type => type.value === cls);
  if (!subType) {
    throw new TypeError(
      `The discriminator "${discriminator.property}" has no subtype for the class ${String(cls?.name)}.`,
    );
  }
  return subType.name;
}

/**
 * What the discriminator of a `@Type` asks for a value. Transforming to a class, the discriminator property of the
 * value names the subtype, or the type function gives the class.
 *
 * @param transformationType - The direction of the transformation.
 * @param metadata - The `@Type` metadata with the discriminator.
 * @param value - The value to transform.
 * @param defaultType - The class to transform the value into when the discriminator names no subtype.
 */
export function discriminate(
  transformationType: TransformationType,
  metadata: DiscriminatedMetadata,
  value: unknown,
  defaultType: AnyClass | undefined,
): Discriminated {
  const { discriminator } = metadata.options;
  switch (transformationType) {
    case TransformationType.PLAIN_TO_CLASS: {
      const name = isObject(value) ? value[discriminator.property] : undefined;
      const subType = discriminator.subTypes.find(type => type.name === name);
      const omittedKey = metadata.options.keepDiscriminatorProperty ? undefined : discriminator.property;
      return { type: subType ? subType.value : defaultType, omittedKey };
    }
    case TransformationType.CLASS_TO_CLASS:
      return { type: isObject(value) ? classOf(value) : undefined };
    case TransformationType.CLASS_TO_PLAIN: {
      if (!isObject(value)) return { type: undefined };
      const written = { property: discriminator.property, name: getDiscriminatorName(discriminator, value) };
      return { type: undefined, written };
    }
  }
}
