/**
 * The built-in classes that `plainToInstance` converts primitive values into: `String`, `Number`, `Boolean`, `Date`,
 * and in Node.js `Buffer`, which its `isBuffer` method tells apart. Given any other class, whose instances are
 * objects, `plainToInstance` takes objects, arrays of objects, `null` and `undefined` only: `URL` and its subclasses
 * take URLs instead of objects.
 */
export type ConversionTarget =
  | StringConstructor
  | NumberConstructor
  | BooleanConstructor
  | DateConstructor
  | {
      /** Tells a `Buffer`: the static method by which the type knows the `Buffer` class of Node.js. */
      isBuffer(value: unknown): boolean;
    };
