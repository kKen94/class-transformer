import type { ScopeOptions } from './scope-options.interface.js';

/**
 * The options of the `@Expose` decorator.
 */
export interface ExposeOptions extends ScopeOptions {
  /**
   * The name of the property in plain objects. `instanceToInstance` ignores it. It applies to properties only.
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
}
