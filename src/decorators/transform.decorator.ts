import type { MemberDecorator, TransformFnParams, TransformOptions } from '../interfaces/index.js';
import { addDecoratorEntry } from '../metadata/decorator-entries.js';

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
    addDecoratorEntry('Transform', 'member', target, key, propertyName => ({
      kind: 'transform',
      metadata: { propertyName, transformFn, options },
    }));
  };
}
