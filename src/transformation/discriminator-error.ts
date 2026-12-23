import { isSharedInstance, nameSharedClass } from '../utils/shared-class.util.js';
import { TransformationError } from './transformation-error.js';

/**
 * Thrown by `plainToInstance` when a value does not name one of the classes it can be: its discriminator property is
 * missing, or holds none of the names, and no fallback class takes it. `@Discriminator` on the class, or the
 * `discriminator` option of `@Type`, says which names there are.
 *
 * Its `path` leads to the name. Its message says where that is and which names there are, such as
 * `shapes[1].kind must be one of the following values: circle, square`, and nothing of what the value holds but its
 * keys, each cut at 100 characters: a server can send it to the client that sent the value.
 */
export class DiscriminatorError extends TransformationError {
  static {
    nameSharedClass(this, 'DiscriminatorError');
  }

  /**
   * Also recognizes the errors of the other build of the library: an application may load both the ESM and the CommonJS
   * build, and catch with the class of one the errors that the other throws.
   */
  static override [Symbol.hasInstance](value: unknown): boolean {
    return isSharedInstance(this, DiscriminatorError, 'DiscriminatorError', value);
  }

  /**
   * The names accepted there, in the order of their declaration, each once.
   */
  readonly names: readonly (string | number)[];

  /**
   * @param path - The keys from the value given to the name.
   * @param names - The names accepted there.
   * @param options - The `cause`: the error of another `plainToInstance`, which a function called for this value.
   */
  constructor(
    path: readonly (string | number)[],
    names: readonly (string | number)[],
    options?: {
      /** The error that this one stands for. */
      cause?: unknown;
    },
  ) {
    super(path, `must be one of the following values: ${names.join(', ')}`, options);
    this.name = 'DiscriminatorError';
    this.names = names;
  }
}
