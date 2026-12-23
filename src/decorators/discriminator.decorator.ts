import type { AnyClass, ClassOnlyDecorator, DiscriminatorOptions } from '../interfaces/index.js';
import { addDecoratorEntry } from '../metadata/decorator-entries.js';
import { checkDiscriminatorProperty, isDecoratorContext } from '../utils/decorator.util.js';

/**
 * Says how the subclasses of a class are told apart: by the name that one of the properties of their plain objects
 * holds. `plainToInstance` then makes an instance of the subclass that the name gives, asked for the class itself, for
 * a property whose type is the class, or for a subclass, which accepts its own name and those of the classes that
 * extend it. `instanceToPlain` writes the name wherever the instance is. A hierarchy of classes takes one.
 *
 * Can be applied to classes, abstract ones included.
 */
export function Discriminator(options: DiscriminatorOptions): ClassOnlyDecorator {
  return (target: unknown, key?: unknown): void => {
    const isOnClass = key === undefined || (isDecoratorContext(key) && key.kind === 'class');
    if (!isOnClass) {
      throw new TypeError('@Discriminator() is for classes: give the discriminator of a property to @Type().');
    }
    addDecoratorEntry('Discriminator', 'any', target, key, () => {
      checkDiscriminatorProperty(`@Discriminator() on ${(target as AnyClass).name}`, options);
      return { kind: 'discriminator', metadata: { propertyName: undefined, options } };
    });
  };
}
