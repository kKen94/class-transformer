import type { MemberDecorator, TypeFunction, TypeOptions } from '../interfaces/index.js';
import { addDecoratorEntry } from '../metadata/decorator-entries.js';
import { checkDiscriminatorProperty, isDecoratorContext } from '../utils/decorator.util.js';
import { getDesignType } from '../utils/index.js';

/**
 * Gives the class of the values of a property: the type function returns it, for the property or for each value, or a
 * discriminator in the options chooses it from a name that each value holds.
 *
 * Without a type function, the class is the type that TypeScript emits with `emitDecoratorMetadata`, read through
 * reflect-metadata: this works with `experimentalDecorators` only.
 *
 * Can be applied to properties, accessors, getters and setters.
 */
export function Type(typeFunction?: TypeFunction, options: TypeOptions = {}): MemberDecorator {
  return (target: unknown, key: unknown): void => {
    addDecoratorEntry('Type', 'member', target, key, propertyName => {
      const { discriminator, collection } = options;
      if (discriminator !== undefined) {
        checkDiscriminatorProperty(`The discriminator of @Type() on ${propertyName}`, discriminator);
      }
      const isStandard = isDecoratorContext(key);
      const designType = isStandard ? undefined : getDesignType(target as object, propertyName);
      const resolvedTypeFunction = typeFunction ?? (designType && ((): typeof designType => designType));
      if (!resolvedTypeFunction) {
        const needed = 'needs a type function, such as @Type(() => Photo)';
        throw new TypeError(
          isStandard
            ? `@Type() on ${propertyName} ${needed}: standard decorators come without the declared type of the property.`
            : `@Type() on ${(target as object).constructor.name}.${propertyName} ${needed}, or emitDecoratorMetadata ` +
                'with reflect-metadata loaded.',
        );
      }
      const reflectedType = collection ?? designType;
      return { kind: 'type', metadata: { propertyName, reflectedType, typeFunction: resolvedTypeFunction, options } };
    });
  };
}
