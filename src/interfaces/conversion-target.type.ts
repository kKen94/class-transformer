/**
 * The built-in classes that `plainToInstance` converts primitive values into: `String`, `Number`, `Boolean`, `Date`,
 * `URL` and its subclasses, which their static methods tell apart, and in Node.js `Buffer`, which its `isBuffer` method
 * tells apart. Given any other class, whose instances are objects, `plainToInstance` takes objects, arrays of objects,
 * `null` and `undefined` only.
 */
export type ConversionTarget =
  | StringConstructor
  | NumberConstructor
  | BooleanConstructor
  | DateConstructor
  | {
      /** Tells a string that makes a URL: with the next two, how the type knows `URL` and its subclasses. */
      canParse(url: string): boolean;
      /** Makes a URL for a `Blob`. */
      createObjectURL(object: never): string;
      /** Releases a URL that `createObjectURL` made. */
      revokeObjectURL(url: string): void;
    }
  | {
      /** Tells a `Buffer`: the static method by which the type knows the `Buffer` class of Node.js. */
      isBuffer(value: unknown): boolean;
    };
