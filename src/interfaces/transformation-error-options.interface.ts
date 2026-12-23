/**
 * Options of a `TransformationError`, and of the errors that extend it.
 */
export interface TransformationErrorOptions {
  /**
   * The keys from the value given to the one that is wrong inside it, such as `['parts', 1]`. Without them, the value
   * given is wrong itself.
   */
  path?: readonly (string | number)[];

  /**
   * The error that this one stands for.
   */
  cause?: unknown;
}
