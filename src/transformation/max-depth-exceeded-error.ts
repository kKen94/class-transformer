import { isSharedInstance, nameSharedClass } from '../utils/shared-class.util.js';
import { TransformationError } from './transformation-error.js';

/**
 * Thrown when a transformation meets a value nested deeper than its `maxDepth` option allows, 64 levels by default.
 * Each object, array, `Set` and `Map` that the transformation walks is a level, the value given to it included, and so
 * are an instance of a subclass of `Date` or `URL` whose own properties it copies, and a value whose `toJSON` it calls.
 * A circular reference nests without end, so it also ends with this error unless `enableCircularCheck` is on.
 *
 * Its message names the limit and nothing of the value, so a server can send it to the client that sent the value. Its
 * `path` shows the properties that refer to each other.
 */
export class MaxDepthExceededError extends TransformationError {
  static {
    nameSharedClass(this, 'MaxDepthExceededError');
  }

  /**
   * Also recognizes the errors of the other build of the library: an application may load both the ESM and the CommonJS
   * build, and catch with the class of one the errors that the other throws.
   */
  static override [Symbol.hasInstance](value: unknown): boolean {
    return isSharedInstance(this, MaxDepthExceededError, 'MaxDepthExceededError', value);
  }

  /**
   * The keys from the value given to the first object that is too deep. The message leaves them out: there is one for
   * each level.
   */
  override readonly path: readonly (string | number)[];

  /**
   * The limit that the value went past: the `maxDepth` option of the transformation.
   */
  readonly maxDepth: number;

  /**
   * @param maxDepth - The `maxDepth` option of the transformation.
   * @param path - The keys from the value given to the first object that is too deep.
   * @param options - The `cause`: the error of another transformation, which a function called for this value.
   */
  constructor(
    maxDepth: number,
    path: readonly (string | number)[] = [],
    options?: {
      /** The error that this one stands for. */
      cause?: unknown;
    },
  ) {
    super([], `is nested more than ${String(maxDepth)} levels deep, the limit of the maxDepth option.`, options);
    this.name = 'MaxDepthExceededError';
    this.path = path;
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
