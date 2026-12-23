/**
 * Where a property of a class is in the plain objects of a transformation.
 */
export interface PlainPlace {
  /**
   * The keys that lead to the value, the outermost first: the name of the property in plain objects, or the keys of the
   * `path` that `@Expose` gives it. Never empty.
   */
  readonly path: readonly string[];

  /**
   * Whether the condition of an `@Exclude({ if })` that applies may leave the property out of some objects: a schema of
   * the plain objects then does not require it.
   */
  readonly conditional: boolean;
}
