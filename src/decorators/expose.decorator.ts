import type { ClassOrMemberDecorator, ExposeOptions } from '../interfaces/index.js';
import { addDecoratorEntry } from '../metadata/decorator-entries.js';

/** The keys that a path never takes: they would reach the prototypes of the objects on the way. */
const PROTOTYPE_KEYS: ReadonlySet<unknown> = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Checks the place that the `name` and `path` options give a property in plain objects: a class takes none, and a
 * property one of the two. A path has two keys or more, each a non-empty string other than `__proto__`, `constructor`
 * and `prototype`.
 */
function checkPlace({ name, path }: ExposeOptions, propertyName: string | undefined): void {
  if (propertyName === undefined) {
    const given = name !== undefined ? 'name' : path !== undefined ? 'path' : undefined;
    if (given !== undefined) throw new TypeError(`@Expose() on a class takes no ${given}: give it to properties.`);
    return;
  }
  if (path === undefined) return;
  const where = `@Expose() on ${propertyName}`;
  if (name !== undefined) throw new TypeError(`${where} takes a name or a path, not both.`);
  const keys: unknown = path;
  if (!Array.isArray(keys) || keys.length < 2) {
    throw new TypeError(`${where} takes a path of two keys or more: give a single key as the name option.`);
  }
  for (const key of keys as unknown[]) {
    if (typeof key !== 'string' || key === '' || PROTOTYPE_KEYS.has(key)) {
      throw new TypeError(
        `${where} takes a path of non-empty strings other than __proto__, constructor and prototype, not ` +
          `${typeof key === 'string' ? JSON.stringify(key) : typeof key}.`,
      );
    }
  }
}

/**
 * Marks a class or a property as exposed. An exposed property is transformed even with the `excludeAll` strategy,
 * and the options can rename it, place it in nested objects, or limit it to some groups, versions or one direction of
 * the transformation. A property takes several, such as one for each direction: a transformation uses the top one of
 * those that apply to it. On a class, it exposes every property, even with the `excludeAll` strategy.
 *
 * Can be applied to classes, properties, accessors, getters and methods.
 */
export function Expose(options: ExposeOptions = {}): ClassOrMemberDecorator {
  return (target: unknown, key?: unknown): void => {
    addDecoratorEntry('Expose', 'any', target, key, propertyName => {
      checkPlace(options, propertyName);
      return { kind: 'expose', metadata: { propertyName, options } };
    });
  };
}
