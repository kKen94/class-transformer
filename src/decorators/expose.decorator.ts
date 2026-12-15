import type { ClassOrMemberDecorator, ExposeOptions } from '../interfaces/index.js';
import { addStandardEntry } from '../metadata/standard-metadata.js';
import { defaultMetadataStorage } from '../metadata/default-metadata-storage.js';
import { getLegacyTarget, getPropertyName, isDecoratorContext } from '../utils/decorator.util.js';

/**
 * Marks a class or a property as exposed. An exposed property is transformed even with the `excludeAll` strategy,
 * and the options can rename it, or limit it to some groups, versions or one direction of the transformation.
 *
 * Can be applied to classes, properties, accessors, getters and methods.
 */
export function Expose(options: ExposeOptions = {}): ClassOrMemberDecorator {
  return (target: unknown, key?: unknown): void => {
    if (isDecoratorContext(key)) {
      const propertyName = key.kind === 'class' ? undefined : getPropertyName('Expose', key);
      addStandardEntry('Expose', key, { kind: 'expose', metadata: { propertyName, options } });
    } else {
      defaultMetadataStorage.addExposeMetadata({ ...getLegacyTarget('Expose', target, key), options });
    }
  };
}
