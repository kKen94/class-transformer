import type { AbortSignalLike } from '../interfaces/index.js';

function ignore(): void {
  // A failure that the transformation reports through another promise.
}

/**
 * A promise that the async transformation makes for itself: it reports a failure through the promise it returns, so
 * that no promise it makes goes unhandled.
 */
export function quiet<T>(promise: Promise<T>): Promise<T> {
  promise.catch(ignore);
  return promise;
}

/**
 * A value that an async transformation has still to compute: the promise of the transformed value, once every promise
 * in it has resolved. It never leaves the transformation, and the sync transformations never make one.
 */
export class Pending {
  /** The promise of the transformed value. */
  readonly promise: Promise<unknown>;

  constructor(promise: Promise<unknown>) {
    this.promise = quiet(promise);
  }
}

/** What a value of the transformation resolves to: the promise of a `Pending`, or the value itself. */
export function settled(value: unknown): unknown {
  return value instanceof Pending ? value.promise : value;
}

/** What there is to wait for in a value: the promise of a `Pending`. */
function awaited(value: unknown): unknown {
  return value instanceof Pending ? value.promise : undefined;
}

/**
 * The values of a list, once those that are `Pending` have resolved. The others stay as they are: one with a `then`,
 * such as a query that the `keepInstancesOf` option keeps, is no promise to wait for.
 */
export async function allSettled(values: readonly unknown[]): Promise<unknown[]> {
  const resolved = await Promise.all(values.map(awaited));
  return values.map((value, index) => (value instanceof Pending ? resolved[index] : value));
}

/**
 * The promise of an async transformation: it settles as the work does, or rejects with the reason of the signal as
 * soon as the signal aborts, even while the work goes on.
 *
 * @param work - The promise of the work.
 * @param signal - The signal of the transformation.
 * @param stop - Called with the reason once the transformation has failed or aborted, so that the work still to come is
 * skipped.
 */
export function untilAborted(
  work: Promise<unknown>,
  signal: AbortSignalLike | undefined,
  stop: (reason: unknown) => void,
): Promise<unknown> {
  const fail = (reason: unknown): never => {
    stop(reason);
    throw reason;
  };
  if (signal === undefined) return work.catch(fail);
  return new Promise((resolve, reject) => {
    const rejectWith = (reason: unknown): void => {
      signal.removeEventListener('abort', abort);
      stop(reason);
      // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors -- What the work or the signal gives.
      reject(reason);
    };
    const abort = (): void => {
      rejectWith(signal.reason);
    };
    if (signal.aborted) {
      abort();
      return;
    }
    signal.addEventListener('abort', abort);
    work.then(value => {
      signal.removeEventListener('abort', abort);
      resolve(value);
    }, rejectWith);
  });
}
