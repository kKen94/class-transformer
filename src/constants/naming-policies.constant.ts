import type { NamingPolicy } from '../interfaces/index.js';

/**
 * snake_case names in plain objects for the camelCase properties of classes, for the `namingPolicy` option: `userId`
 * is written `user_id`, `XMLHttpRequest` is written `xml_http_request`, and `addressLine1` is written `address_line1`.
 *
 * `toPlain` puts an underscore between a lowercase letter or a digit and an uppercase letter, and between two uppercase
 * letters when the second is followed by a lowercase letter, then writes the name in lowercase: a digit never starts a
 * word, and the underscores of the name stay. `toClass` removes an underscore that sits between a letter or a digit
 * and a lowercase letter, and writes that letter in uppercase: `user_id` gives `userId`, and the other underscores
 * stay, as in `_id`, `__v` and `a_1`.
 */
export const snakeCaseNaming: NamingPolicy = Object.freeze({
  toPlain: (propertyName: string): string =>
    propertyName
      .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
      .replace(/([A-Z])([A-Z][a-z])/g, '$1_$2')
      .toLowerCase(),
  toClass: (plainName: string): string =>
    plainName.replace(/(?<=[A-Za-z0-9])_([a-z])/g, (_match: string, letter: string) => letter.toUpperCase()),
});
