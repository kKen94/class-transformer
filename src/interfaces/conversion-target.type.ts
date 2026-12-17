/**
 * The built-in classes that `plainToInstance` converts primitive values into: `String`, `Number`, `Boolean`, `Date`,
 * and in Node.js `Buffer`, which its `isBuffer` method tells apart. Given any other class, whose instances are
 * objects, `plainToInstance` takes objects, arrays of objects, `null` and `undefined` only.
 */
export type ConversionTarget =
  StringConstructor | NumberConstructor | BooleanConstructor | DateConstructor | { isBuffer(value: unknown): boolean };
