/**
 * Thrown when a transformation meets a value nested deeper than its `maxDepth` option allows, 64 levels by default.
 * Each object, array, `Set` and `Map` that the transformation walks is a level, the value given to it included, and so
 * is an instance of a subclass of `Date` or `URL` whose own properties it copies. A circular reference nests without
 * end, so it also ends with this error unless `enableCircularCheck` is on.
 *
 * It extends `RangeError`, the class of the stack overflow that the limit prevents. Its message names the limit and
 * nothing of the value, so a server can send it to the client that sent the value.
 */
export class MaxDepthExceededError extends RangeError {
  /**
   * The limit that the value went past: the `maxDepth` option of the transformation.
   */
  readonly maxDepth: number;

  /**
   * @param maxDepth - The `maxDepth` option of the transformation.
   */
  constructor(maxDepth: number) {
    super(`The value is nested more than ${String(maxDepth)} levels deep, the limit of the maxDepth option.`);
    this.name = 'MaxDepthExceededError';
    this.maxDepth = maxDepth;
  }
}

/**
 * The `maxDepth` option, which must be a positive integer or `Infinity`: anything else throws a `RangeError`.
 *
 * @param maxDepth - The option.
 * @returns The option.
 */
export function checkMaxDepth(maxDepth: number): number {
  if (maxDepth === Infinity || (Number.isInteger(maxDepth) && maxDepth > 0)) return maxDepth;
  throw new RangeError(`The maxDepth option must be a positive integer or Infinity, not ${String(maxDepth)}.`);
}
