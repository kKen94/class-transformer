import type { ClassOrMemberDecorator, ExcludeOptions } from '../interfaces/index.js';
import { addDecoratorEntry } from '../metadata/decorator-entries.js';

/**
 * Marks a class or a property as excluded. An excluded property is left out of the transformation, even when an
 * `@Expose` exposes it; the options can limit this to some groups, versions or one direction of the transformation. On
 * a class, it leaves out every property without an `@Expose`.
 *
 * Can be applied to classes, properties, accessors, getters and methods.
 */
export function Exclude(options: ExcludeOptions = {}): ClassOrMemberDecorator {
  return (target: unknown, key?: unknown): void => {
    addDecoratorEntry('Exclude', 'any', target, key, propertyName => ({
      kind: 'exclude',
      metadata: { propertyName, options },
    }));
  };
}
