/**
 * The part of an `AbortSignal` that the async transformations use. The `AbortSignal` of Node.js and of browsers has
 * it; the library declares it itself, since it depends on the type declarations of neither.
 */
export interface AbortSignalLike {
  /** Whether the signal has aborted. */
  readonly aborted: boolean;

  /** Why the signal aborted: what the transformation rejects with. */
  readonly reason: unknown;

  /** Calls the listener when the signal aborts. */
  addEventListener(type: 'abort', listener: () => void, options?: { once?: boolean }): void;

  /** Stops calling a listener that `addEventListener` added. */
  removeEventListener(type: 'abort', listener: () => void): void;
}

/**
 * The `AbortSignal` that the type declarations of the application declare, those of Node.js or of browsers, or else
 * {@link AbortSignalLike}: the type of the `signal` option of the async transformations, and of the `signal` that
 * `@Transform` functions receive there.
 */
export type PlatformAbortSignal = typeof globalThis extends {
  /** The `AbortSignal` class, when the type declarations of the application declare one. */
  AbortSignal: {
    /** The prototype of the class, whose type is the type of its instances. */
    prototype: infer Signal;
  };
}
  ? Signal
  : AbortSignalLike;
