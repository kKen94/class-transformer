/**
 * When a decorator applies: the versions, the groups and the direction of the transformations it takes part in. The
 * options of `@Expose`, `@Exclude` and `@Transform` extend it.
 */
export interface ScopeOptions {
  /**
   * The first version of the transformation that the decorator applies to, included. It applies to a transformation
   * without a version too.
   *
   * Example:
   * ```ts
   * instanceToPlain(payload, { version: 1.0 });
   * ```
   */
  since?: number;

  /**
   * The version of the transformation from which the decorator no longer applies: it applies before it, and to a
   * transformation without a version.
   *
   * Example:
   * ```ts
   * instanceToPlain(payload, { version: 1.0 });
   * ```
   */
  until?: number;

  /**
   * The groups of the decorator: it applies only when the transformation has one of them.
   *
   * Example:
   * ```ts
   * instanceToPlain(payload, { groups: ['user'] });
   * ```
   */
  groups?: string[];

  /**
   * Applies the decorator only to the transformations that make instances: from a plain object to an instance of a
   * class, and from an instance to its copy.
   */
  toClassOnly?: boolean;

  /**
   * Applies the decorator only when transforming from an instance of a class to a plain object.
   */
  toPlainOnly?: boolean;
}
