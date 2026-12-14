import type { MemberDecorator, TransformFnParams, TransformOptions } from '../interfaces/index.js';
import { addStandardEntry } from '../standard-metadata.js';
import { defaultMetadataStorage } from '../storage.js';
import { getLegacyMember, getPropertyName, isDecoratorContext } from './decorator-helpers.js';

/**
 * Transforms the value of a property with the given function, which returns the new value.
 *
 * Can be applied to properties, accessors, getters and setters.
 */
export function Transform(
  transformFn: (params: TransformFnParams) => unknown,
  options: TransformOptions = {}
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
