import type { ClassOrMemberDecorator, ExcludeOptions } from '../interfaces/index.js';
import { addDecoratorEntry } from '../metadata/decorator-entries.js';

/**
 * Marks a class or a property as excluded. An excluded property is left out of the transformation, even when an
 * `@Expose` exposes it; the options can limit this to some groups, versions or one direction of the transformation, or
 * to the objects for which a condition is true. On a class, it leaves out every property without an `@Expose`.
 *
 * Can be applied to classes, properties, accessors, getters and methods.
 *
 * @typeParam V - The type of the value that the condition receives.
 * @typeParam O - The type of the object that holds the property.
 * @typeParam C - The type of the `context` option.
 */
export function Exclude<V = unknown, O = Record<string, unknown>, C = unknown>(
  options: ExcludeOptions<V, O, C> = {},
): ClassOrMemberDecorator {
  return (target: unknown, key?: unknown): void => {
    addDecoratorEntry('Exclude', 'any', target, key, propertyName => {
      if (propertyName === undefined && options.if !== undefined) {
        throw new TypeError('@Exclude() on a class takes no if option: give it to properties.');
      }
      if (options.if !== undefined && typeof options.if !== 'function') {
        throw new TypeError(`@Exclude() on ${String(propertyName)} takes a function as its if option.`);
      }
      return { kind: 'exclude', metadata: { propertyName, options: options as ExcludeOptions } };
    });
  };
}
