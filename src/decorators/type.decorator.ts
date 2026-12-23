import type { MemberDecorator, TypeFunction, TypeOptions } from '../interfaces/index.js';
import { addDecoratorEntry } from '../metadata/decorator-entries.js';
import { isDecoratorContext } from '../utils/decorator.util.js';
import { getDesignType } from '../utils/index.js';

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
    addDecoratorEntry('Type', 'member', target, key, propertyName => {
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
      const reflectedType = options.collection ?? designType;
      return { kind: 'type', metadata: { propertyName, reflectedType, typeFunction: resolvedTypeFunction, options } };
    });
  };
}
