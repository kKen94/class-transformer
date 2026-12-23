import { isSharedInstance, nameSharedClass } from '../utils/shared-class.util.js';

/**
 * Thrown by a transformation that a value stops by what it holds, not by a mistake of the program: `plainToInstance`
 * was given a text, or another value that is no object, to make an instance of a class from. `DiscriminatorError` and
 * `MaxDepthExceededError` extend it, so a server that transforms what its clients send catches this class, and answers
 * that the request is wrong.
 *
 * Its message says where the value is and what it should be, and nothing of what it holds: a server can send it to the
 * client that sent the value.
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
   * @param message - What is wrong with the value.
   * @param options - The `cause`: the error that this one stands for.
   */
  constructor(
    message: string,
    options?: {
      /** The error that this one stands for. */
      cause?: unknown;
    },
  ) {
    super(message, options);
    this.name = 'TransformationError';
  }
}
