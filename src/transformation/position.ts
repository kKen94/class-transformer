import { DEFAULT_MAX_DEPTH } from '../constants/default-max-depth.constant.js';
import type { AnyClass, ClassTransformOptions } from '../interfaces/index.js';
import { DiscriminatorError } from './discriminator-error.js';
import { checkMaxDepth, MaxDepthExceededError } from './max-depth-exceeded-error.js';
import { TransformationError } from './transformation-error.js';

/** What stands for the key of an object being walked until the first of its values is transformed. */
const NO_KEY = Symbol('no key');

/** The text of a key of a `Map`: one that has none, such as an object without a prototype, is named by its kind. */
function textOf(key: unknown): string {
  try {
    return String(key);
  } catch {
    return Object.prototype.toString.call(key);
  }
}

/** The way to an object being walked. No way ever changes, so that a part that waits for a promise can keep its own. */
interface Way {
  /** The key that leads to the object in the one that holds it, or the keys of its path. */
  readonly key: unknown;
  /** The way to the object that holds it, if one does. */
  readonly before: Way | undefined;
}

/**
 * Where one transformation is in the value that it was given: how deep, inside which objects, and under which keys.
 */
export class Position {
  readonly #maxDepth: number;
  /** Whether the keys are those of the plain objects of a client, which the errors name: in `plainToInstance`. */
  readonly #readsInput: boolean;
  /** How many objects, arrays, Sets and Maps are being walked. */
  #depth = 0;
  /** The depth of the outermost of them that is no array or `Set` given to the transformation, if there is one. */
  #objectDepth = Infinity;
  /**
   * The objects, arrays, Sets and Maps being walked, for the `enableCircularCheck` option to find circular references.
   */
  #walked: Set<unknown> | undefined;
  /** The way to the object being walked, if there is one. */
  #way: Way | undefined;
  /** The key of the value being transformed in the object being walked, or the keys of its path. */
  #key: unknown = NO_KEY;
  /** The last error made here, which holds the keys that lead to its value already. */
  #error: TransformationError | undefined;

  constructor({ maxDepth = DEFAULT_MAX_DEPTH, enableCircularCheck }: ClassTransformOptions, readsInput: boolean) {
    this.#maxDepth = checkMaxDepth(maxDepth);
    this.#walked = enableCircularCheck === true ? new Set() : undefined;
    this.#readsInput = readsInput;
  }

  /** How many objects, arrays, Sets and Maps the value being transformed is in. */
  get depth(): number {
    return this.#depth;
  }

  /** Whether the value being transformed was given to the transformation: by itself, or in an array or a `Set`. */
  get isGiven(): boolean {
    return this.#objectDepth === Infinity;
  }

  /**
   * Goes into an object, an array, a `Set` or a `Map`: one level deeper, within the `maxDepth` option. An error ends
   * the transformation, or the part of it that waited for a promise: nothing leaves the object then, and `locate` finds
   * the position where the error was thrown.
   *
   * @param value - The object.
   * @param isObject - Whether what it holds was not given to the transformation.
   */
  enter(value: object, isObject = true): void {
    if (this.#depth >= this.#maxDepth) {
      throw (this.#error = new MaxDepthExceededError(this.#maxDepth, { path: this.#path() }));
    }
    if (isObject) this.#objectDepth = Math.min(this.#objectDepth, this.#depth);
    this.#depth++;
    this.#way = { key: this.#key, before: this.#way };
    this.#key = NO_KEY;
    this.#walked?.add(value);
  }

  /** Comes back out of an object given to `enter`. */
  leave(value: object): void {
    this.#depth--;
    if (this.#depth === this.#objectDepth) this.#objectDepth = Infinity;
    this.#key = this.#way?.key;
    this.#way = this.#way?.before;
    this.#walked?.delete(value);
  }

  /** Goes to a value of the object being walked: under its key, or the keys of its path. */
  moveTo(key: unknown): void {
    this.#key = key;
  }

  /** Tells a circular reference, which `enableCircularCheck` finds: an object being walked. */
  isWalking(value: unknown): boolean {
    return this.#walked?.has(value) === true;
  }

  /**
   * The error of a value here that is a `Map` or no object, where an instance of a class is made from an object. It
   * tells the kind of the value, never the value.
   */
  notAnObject(value: unknown, cls: AnyClass): TransformationError {
    const kind = value instanceof Map ? 'Map' : typeof value;
    const reason = `must be an object, not a ${kind}, to become an instance of ${cls.name || 'a class'}`;
    return (this.#error = new TransformationError(reason, { path: this.#path() }));
  }

  /**
   * The error of a value here whose discriminator names none of the classes that it can be.
   *
   * @param property - The property that names the class.
   * @param names - The names accepted here.
   */
  unknownName(property: string, names: Iterable<string | number>): DiscriminatorError {
    const error = new DiscriminatorError([...names], { path: [...this.#path(), property] });
    this.#error = error;
    return error;
  }

  /**
   * The error to throw for one that was thrown here. A `TransformationError` that a function of the application threw for
   * the value, or let through from the `plainToInstance` that it called, gets the keys that lead here: whoever sent the
   * value then finds what is wrong in it.
   */
  locate(error: unknown): unknown {
    if (!this.#readsInput || !(error instanceof TransformationError) || error === this.#error) return error;
    const options = { path: [...this.#path(), ...error.path], cause: error };
    if (error instanceof DiscriminatorError) return new DiscriminatorError(error.names, options);
    if (error instanceof MaxDepthExceededError) return new MaxDepthExceededError(error.maxDepth, options);
    return new TransformationError(error.reason, options);
  }

  /**
   * Keeps this position for a promise: the function that it returns runs another one here, once the promise settles.
   * The transformation is nowhere then, since nothing else of it runs.
   */
  keep(): (run: () => unknown) => unknown {
    const [depth, objectDepth, way, key] = [this.#depth, this.#objectDepth, this.#way, this.#key];
    const walked = this.#walked && new Set(this.#walked);
    return run => {
      this.#depth = depth;
      this.#objectDepth = objectDepth;
      this.#way = way;
      this.#key = key;
      this.#walked = walked;
      try {
        return run();
      } catch (error) {
        throw this.locate(error);
      }
    };
  }

  /** The keys that lead here from the value given: a key that is no number as text. */
  #path(): (string | number)[] {
    const keys = [this.#key];
    for (let way = this.#way; way !== undefined; way = way.before) keys.push(way.key);
    return keys
      .reverse()
      .flat()
      .filter(key => key !== NO_KEY)
      .map(key => (typeof key === 'number' ? key : textOf(key)));
  }
}
