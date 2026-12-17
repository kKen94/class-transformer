import type { MemberDecorator, TransformFnParams, TransformOptions } from '../interfaces/index.js';
import { addStandardEntry } from '../metadata/standard-metadata.js';
import { defaultMetadataStorage } from '../metadata/default-metadata-storage.js';
import { getLegacyMember, getPropertyName, isDecoratorContext } from '../utils/decorator.util.js';

/**
 * Transforms the value of a property with the given function, which returns the new value.
 *
 * Can be applied to properties, accessors, getters and setters.
 */
export function Transform(
  transformFn: (params: TransformFnParams) => unknown,
  options: TransformOptions = {},
): MemberDecorator {
  return (target: unknown, key: unknown): void => {
    if (isDecoratorContext(key)) {
      const propertyName = getPropertyName('Transform', key);
      addStandardEntry('Transform', key, { kind: 'transform', metadata: { propertyName, transformFn, options } });
    } else {
      defaultMetadataStorage.addTransformMetadata({
        ...getLegacyMember('Transform', target, key),
        transformFn,
        options,
      });
    }
  };
}
