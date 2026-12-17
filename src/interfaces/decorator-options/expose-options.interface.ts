/**
 * The options of the `@Expose` decorator.
 */
export interface ExposeOptions {
  /**
   * The name of the property in plain objects. `instanceToInstance` ignores it.
   */
  name?: string;

  /**
   * The keys of the place of the property in plain objects, when it sits in nested objects: `['customer', 'fullName']`
   * reads the property from `plain.customer.fullName`, and writes it back there. The keys are a list, so that a key
   * may contain a dot. A path takes two keys or more, which are non-empty strings other than `__proto__`,
   * `constructor` and `prototype`; it excludes `name`, and applies to properties only. `instanceToInstance` ignores
   * it.
   *
   * Example:
   * ```ts
   * @Expose({ path: ['customer', 'fullName'] })
   * customerName: string;
   * ```
   */
  path?: readonly string[];

  /**
   * The first version of the transformation that exposes the property, included.
   *
   * Example:
   * ```ts
   * instanceToPlain(payload, { version: 1.0 });
   * ```
   */
  since?: number;

  /**
   * The version of the transformation from which the property is no longer exposed: the property is exposed before
   * it.
   *
   * Example:
   * ```ts
   * instanceToPlain(payload, { version: 1.0 });
   * ```
   */
  until?: number;

  /**
   * The groups the property belongs to: it is exposed only when the transformation has one of them.
   *
   * Example:
   * ```ts
   * instanceToPlain(payload, { groups: ['user'] });
   * ```
   */
  groups?: string[];

  /**
   * Exposes the property only when transforming from a plain object to an instance of a class.
   */
  toClassOnly?: boolean;

  /**
   * Exposes the property only when transforming from an instance of a class to a plain object.
   */
  toPlainOnly?: boolean;
}
