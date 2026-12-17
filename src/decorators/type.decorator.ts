import type { MemberDecorator, TypeFunction, TypeOptions } from '../interfaces/index.js';
import { addStandardEntry } from '../metadata/standard-metadata.js';
import { defaultMetadataStorage } from '../metadata/default-metadata-storage.js';
import { getDesignType } from '../utils/index.js';
import { getLegacyMember, getPropertyName, isDecoratorContext } from '../utils/decorator.util.js';

/**
 * Gives the class of the values of a property: the type function returns it, and a discriminator in the options can
 * choose it from the value.
 *
 * Without a type function, the class is the type that TypeScript emits with `emitDecoratorMetadata`, read through
 * reflect-metadata: this works with `experimentalDecorators` only.
 *
 * Can be applied to properties, accessors, getters and setters.
 */
export function Type(typeFunction?: TypeFunction, options: TypeOptions = {}): MemberDecorator {
  return (target: unknown, key: unknown): void => {
    if (isDecoratorContext(key)) {
      const propertyName = getPropertyName('Type', key);
      if (!typeFunction) {
        throw new TypeError(
          `@Type() on ${propertyName} needs a type function, such as @Type(() => Photo): standard decorators come ` +
            'without the declared type of the property.',
        );
      }
      addStandardEntry('Type', key, {
        kind: 'type',
        metadata: { propertyName, reflectedType: options.collection, typeFunction, options },
      });
      return;
    }

    const { target: cls, propertyName } = getLegacyMember('Type', target, key);
    const designType = getDesignType(target as object, propertyName);
    const resolvedTypeFunction = typeFunction ?? (designType && ((): typeof designType => designType));
    if (!resolvedTypeFunction) {
      throw new TypeError(
        `@Type() on ${cls.name}.${propertyName} needs a type function, such as @Type(() => Photo), or ` +
          'emitDecoratorMetadata with reflect-metadata loaded.',
      );
    }
    defaultMetadataStorage.addTypeMetadata({
      target: cls,
      propertyName,
      reflectedType: options.collection ?? designType,
      typeFunction: resolvedTypeFunction,
      options,
    });
  };
}
