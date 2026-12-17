/**
 * Tells whether a value is a promise or another thenable: an object with a `then` method, which `await` and
 * `Promise.resolve` treat alike. A function with a `then` method is not one, as in class-validator and
 * routing-controllers.
 */
export function isPromise(value: unknown): value is PromiseLike<unknown> {
  return typeof value === 'object' && value !== null && typeof (value as { then?: unknown }).then === 'function';
}
