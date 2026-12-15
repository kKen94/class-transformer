import type { ClassOrMemberDecorator, ExcludeOptions } from '../interfaces/index.js';
import { addStandardEntry } from '../metadata/standard-metadata.js';
import { defaultMetadataStorage } from '../metadata/default-metadata-storage.js';
import { getLegacyTarget, getPropertyName, isDecoratorContext } from '../utils/decorator.util.js';

/**
 * Marks a class or a property as excluded. An excluded property is left out of the transformation; the options can
 * limit this to one direction of the transformation.
 *
 * Can be applied to classes, properties, accessors, getters and methods.
 */
export function Exclude(options: ExcludeOptions = {}): ClassOrMemberDecorator {
  return (target: unknown, key?: unknown): void => {
    if (isDecoratorContext(key)) {
      const propertyName = key.kind === 'class' ? undefined : getPropertyName('Exclude', key);
      addStandardEntry('Exclude', key, { kind: 'exclude', metadata: { propertyName, options } });
    } else {
      defaultMetadataStorage.addExcludeMetadata({ ...getLegacyTarget('Exclude', target, key), options });
    }
  };
}
