import { placeText } from '../utils/place.util.js';
import { isSharedInstance, nameSharedClass } from '../utils/shared-class.util.js';

/**
 * Thrown by a transformation that a value stops by what it holds, not by a mistake of the program: `plainToInstance`
 * was given a text, or another value that is no object, to make an instance of a class from. `DiscriminatorError` and
 * `MaxDepthExceededError` extend it, so a server that transforms what its clients send catches this class, and answers
 * that the request is wrong.
 *
 * Its message says where the value is wrong and what it should be, such as `[1] must be an object, not a string, to
 * become an instance of User`, and nothing of what it holds but its keys, each cut at 100 characters: a server can send
 * it to the client that sent the value.
 *
 * A function of `@Transform` can throw one too, to refuse a value: it gets the keys that lead to that value.
 */
export class TransformationError extends Error {
  static {
    nameSharedClass(this, 'TransformationError');
  }

  /**
   * Also recognizes the errors of the other build of the library: an application may load both the ESM and the CommonJS
   * build, and catch with the class of one the errors that the other throws.
   */
  static override [Symbol.hasInstance](value: unknown): boolean {
    return isSharedInstance(this, TransformationError, 'TransformationError', value);
  }

  /**
   * The keys from the value given to the transformation to the one that is wrong, as the plain object has them:
   * `['shapes', 1, 'kind']`. The position in a list is a number, and so is a key of a `Map` that is one. Empty when the
   * value given is wrong itself.
   */
  readonly path: readonly (string | number)[];

  /**
   * What is wrong there, as the message says it after the place: `must be an object, not a string`.
   */
  readonly reason: string;

  /**
   * @param path - The keys from the value given to the one that is wrong: `[]` for the value itself.
   * @param reason - What is wrong with it, to be read after its place.
   * @param options - The `cause`: the error of another transformation, which a function called for this value.
   */
  constructor(
    path: readonly (string | number)[],
    reason: string,
    options?: {
      /** The error that this one stands for. */
      cause?: unknown;
    },
  ) {
    super(`${placeText(path) || 'The value'} ${reason}`, options);
    this.name = 'TransformationError';
    this.path = path;
    this.reason = reason;
  }
}
