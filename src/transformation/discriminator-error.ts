import { placeText } from '../utils/place.util.js';
import { isSharedInstance, nameSharedClass } from '../utils/shared-class.util.js';
import { TransformationError } from './transformation-error.js';

/**
 * Thrown by `plainToInstance` when a value does not name one of the classes it can be: its discriminator property is
 * missing, or holds none of the names, and no fallback class takes it. `@Discriminator` on the class, or the
 * `discriminator` option of `@Type`, says which names there are.
 *
 * Its message says where the name is missing and which names there are, such as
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
   * The keys from the value given to `plainToInstance` to the name, as the plain object has them:
   * `['shapes', 1, 'kind']`. The position in a list is a number, and so is a key of a `Map` that is one.
   */
  readonly path: readonly (string | number)[];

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
    super(`${placeText(path)} must be one of the following values: ${names.join(', ')}`, options);
    this.name = 'DiscriminatorError';
    this.path = path;
    this.names = names;
  }
}
