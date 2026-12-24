import { MaxDepthExceededError } from './max-depth-exceeded-error.js';
import { unlessSkipped } from './object-writes.js';
import { Pending, quiet, settled } from './pending.js';
import type { Position } from './position.js';
import { Turns } from './turns.js';

/** Parts of a transformation that end together. */
interface Branch {
  /** Why the parts still to come do not run, once there is a reason. */
  end?: { readonly reason: unknown };
}

/**
 * Runs a transformation in parts: the walk of the value, and one part for each promise that it meets, which goes on with
 * what the promise resolves to, where the promise was in the value.
 */
export class Parts {
  readonly #position: Position;
  /** Whether the transformation waits for the promises it meets: the async functions. */
  readonly #async: boolean;
  readonly #turns = new Turns();
  /** The branch of all the parts of an async transformation: a failure of one is that of the whole. */
  readonly #whole: Branch = {};
  /**
   * The branch of the part of a sync transformation that is running. Each promise that the walk of the value meets starts
   * one, of the parts that come from it.
   */
  #branch: Branch | undefined;
  /** The promises that the part of a sync transformation that is running has made. */
  #made: Promise<unknown>[] = [];

  constructor(position: Position, isAsync: boolean) {
    this.#position = position;
    this.#async = isAsync;
  }

  /** Ends an async transformation that has failed or aborted: the parts still to come do not run. */
  stop(reason: unknown): void {
    this.#whole.end = { reason };
  }

  /**
   * Runs a part. When it throws, nobody gets the promises that it has made: a rejection of one of them is no unhandled
   * one, since the promise that it comes from is the caller's.
   */
  run(part: () => unknown): unknown {
    this.#made = [];
    try {
      return part();
    } catch (error) {
      for (const promise of this.#made) void quiet(promise);
      throw error;
    }
  }

  /**
   * Calls `then` with the value of a promise once it resolves, where the promise was in the transformation: the sync
   * transformations leave promises as promises, of the result; the async ones wait for it, as a `Pending` value.
   */
  later(value: PromiseLike<unknown> | Pending, then: (data: unknown) => unknown): unknown {
    const here = this.#position.keep();
    const { depth } = this.#position;
    // The sync transformations wait for no promise: one that never settles holds nothing but its own value.
    const isAwaited = this.#async && !(value instanceof Pending);
    this.#turns.meet(depth, isAwaited);
    const branch = this.#async ? this.#whole : (this.#branch ?? {});
    // In a sync transformation, the promises that the branch met before its end keep an outcome of their own.
    const isMetLate = branch.end !== undefined;
    const goOn = (data: unknown): unknown => {
      this.#branch = branch;
      try {
        if (branch.end !== undefined && (this.#async || isMetLate)) throw branch.end.reason;
        const result = here(() => this.run(() => settled(then(data))));
        if (this.#async) return result;
        // The promise of a toJSON, which rejects this one too when it leads too deep.
        if (result instanceof Promise) result.catch(ignoreTooDeep);
        return unlessSkipped(result);
      } catch (error) {
        // A value nested too deep may lead back to itself through its promises: the parts to come would have no end. Its
        // promises reject for whoever reads them; one that nobody reads is no unhandled rejection of the application.
        if (this.#async || error instanceof MaxDepthExceededError) {
          branch.end = { reason: error };
          void quiet(promise);
        }
        throw error;
      }
    };
    const ignoreTooDeep = (error: unknown): void => {
      if (error instanceof MaxDepthExceededError) void quiet(promise);
    };
    const promise = Promise.resolve(settled(value)).then(
      data => this.#turns.take(depth, isAwaited, () => goOn(data)),
      (error: unknown) => {
        // What a transformed value waits for has given its error the position where it was thrown.
        if (value instanceof Pending) throw error;
        return here(() => {
          throw error;
        });
      },
    );
    if (this.#async) return new Pending(promise);
    this.#made.push(promise);
    return promise;
  }
}
