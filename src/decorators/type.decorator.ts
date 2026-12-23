import type { MemberDecorator, TypeFunction, TypeOptions } from '../interfaces/index.js';
import { addDecoratorEntry } from '../metadata/decorator-entries.js';
import { checkDiscriminator, checkReturnsClass, isDecoratorContext } from '../utils/decorator.util.js';
import { getDesignType } from '../utils/index.js';

/**
 * Gives the class of the values of a property: the type function returns it, for the property or for each value, or a
 * discriminator in the options chooses it from a name that each value holds.
 *
 * Without a type function, the class is the type that TypeScript emits with `emitDecoratorMetadata`, read through
 * reflect-metadata: this works with `experimentalDecorators` only.
 *
 * Can be applied to properties, accessors, getters and setters.
 *
 * @typeParam V - The type of the value that the type function receives.
 * @typeParam C - The type of the `context` option.
 */
export function Type<V = unknown, C = unknown>(
  typeFunction?: TypeFunction<V, C>,
  options: TypeOptions = {},
): MemberDecorator {
  return (target: unknown, key: unknown): void => {
    addDecoratorEntry('Type', 'member', target, key, propertyName => {
      const { discriminator, collection } = options;
      checkReturnsClass(`@Type() on ${propertyName}`, typeFunction, code => `@Type(${code})`);
      if (discriminator !== undefined) {
        checkDiscriminator(`The discriminator of @Type() on ${propertyName}`, discriminator);
      }
      const isStandard = isDecoratorContext(key);
      const designType = isStandard ? undefined : getDesignType(target as object, propertyName);
      const declared = designType && ((): typeof designType => designType);
      const resolvedTypeFunction = (typeFunction as TypeFunction | undefined) ?? declared;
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
