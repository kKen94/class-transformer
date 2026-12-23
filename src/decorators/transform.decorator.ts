import type { MemberDecorator, TransformFnParams, TransformMetadata, TransformOptions } from '../interfaces/index.js';
import { addDecoratorEntry } from '../metadata/decorator-entries.js';

/**
 * Transforms the value of a property with the given function, which returns the new value.
 *
 * Can be applied to properties, accessors, getters and setters.
 *
 * @typeParam V - The type of the value that the function receives.
 * @typeParam O - The type of the object that holds the property.
 * @typeParam C - The type of the `context` option.
 */
export function Transform<V = unknown, O = Record<string, unknown>, C = unknown>(
  transformFn: (params: TransformFnParams<V, O, C>) => unknown,
  options: TransformOptions = {},
): MemberDecorator {
  return (target: unknown, key: unknown): void => {
    addDecoratorEntry('Transform', 'member', target, key, propertyName => ({
      kind: 'transform',
      metadata: { propertyName, transformFn: transformFn as TransformMetadata['transformFn'], options },
    }));
  };
}
