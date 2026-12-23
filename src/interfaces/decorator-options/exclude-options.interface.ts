import type { TransformFnParams } from '../metadata/transform-fn-params.interface.js';
import type { ScopeOptions } from './scope-options.interface.js';

/**
 * The options of the `@Exclude` decorator: when it applies.
 *
 * @typeParam V - The type of the value that the condition receives.
 * @typeParam O - The type of the object that holds the property.
 * @typeParam C - The type of the `context` option.
 */
export interface ExcludeOptions<V = unknown, O = Record<string, unknown>, C = unknown> extends ScopeOptions {
  /**
   * Leaves the property out of the objects for which it returns true. It is asked for each object that has the
   * property or whose class exposes it, when the other options let the decorator apply, before the `@Transform`
   * functions and the conversion of the value; in the async transformations, once a promise has resolved. It must
   * return a boolean: a promise makes the transformation throw a `TypeError`. It applies to properties only.
   *
   * Transforming to a class, the object that it receives is input: do not let it decide what a client may set. Let
   * `context` decide.
   *
   * Example:
   * ```ts
   * @Exclude({ if: ({ context }: TransformFnParams<unknown, User, Session | undefined>) => !context?.isAdmin })
   * email: string;
   * ```
   */
  if?: (params: TransformFnParams<V, O, C>) => boolean;
}
