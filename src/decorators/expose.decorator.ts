import type { ClassOrMemberDecorator, ExposeOptions } from '../interfaces/index.js';
import { addStandardEntry } from '../metadata/standard-metadata.js';
import { defaultMetadataStorage } from '../metadata/default-metadata-storage.js';
import { getLegacyTarget, getPropertyName, isDecoratorContext } from '../utils/decorator.util.js';

/** The keys that a path never takes: they would reach the prototypes of the objects on the way. */
const PROTOTYPE_KEYS: ReadonlySet<unknown> = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Checks the `path` option: two keys or more, each a non-empty string other than `__proto__`, `constructor` and
 * `prototype`, on a property, without the `name` option.
 */
function checkPath(options: ExposeOptions, propertyName: string | undefined): void {
  const { path } = options;
  if (path === undefined) return;
  if (propertyName === undefined) throw new TypeError('@Expose() on a class takes no path: give it to properties.');
  const where = `@Expose() on ${propertyName}`;
  if (options.name !== undefined) throw new TypeError(`${where} takes a name or a path, not both.`);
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
 * the transformation.
 *
 * Can be applied to classes, properties, accessors, getters and methods.
 */
export function Expose(options: ExposeOptions = {}): ClassOrMemberDecorator {
  return (target: unknown, key?: unknown): void => {
    if (isDecoratorContext(key)) {
      const propertyName = key.kind === 'class' ? undefined : getPropertyName('Expose', key);
      checkPath(options, propertyName);
      addStandardEntry('Expose', key, { kind: 'expose', metadata: { propertyName, options } });
    } else {
      const member = getLegacyTarget('Expose', target, key);
      checkPath(options, member.propertyName);
      defaultMetadataStorage.addExposeMetadata({ ...member, options });
    }
  };
}
