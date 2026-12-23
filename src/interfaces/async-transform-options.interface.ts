import type { PlatformAbortSignal } from './abort-signal-like.interface.js';
import type { ClassTransformOptions } from './class-transformer-options.interface.js';

/**
 * The options of `plainToInstanceAsync`, `instanceToPlainAsync` and `instanceToInstanceAsync`: those of the sync
 * transformations, and a signal that aborts the work.
 *
 * @typeParam C - The type of the `context` option.
 */
export interface AsyncTransformOptions<C = unknown> extends ClassTransformOptions<C> {
  /**
   * Aborts the transformation: an aborted signal makes the promise it returns reject with the reason of the signal, at
   * once, even while promises of the value are pending. `AbortSignal.timeout(ms)` gives a timeout. The `@Transform`
   * functions receive it in `params.signal`, to stop their own work.
   */
  signal?: PlatformAbortSignal;
}
