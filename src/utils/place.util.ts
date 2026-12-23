/**
 * The characters that `JSON.stringify` leaves as they are and that could still forge what a log or a terminal shows:
 * the control characters past the ASCII ones, the line and paragraph separators, and the bidirectional formatting
 * characters, which reorder the text around them.
 */
const UNPRINTABLE = /[\u007f-\u009f\u061c\u200e\u200f\u2028\u2029\u202a-\u202e\u2066-\u2069]/gu;

/** A key that needs no quotes: an identifier of JavaScript. */
const IDENTIFIER = /^[\p{ID_Start}$_][\p{ID_Continue}$\u200c\u200d]*$/u;

/** How many characters of a key are written: a client chooses the keys of a record, which may be of any length. */
const MAX_KEY_LENGTH = 100;

/** A key as it is when it is an identifier, else quoted as a JSON string, on one line. A long one is cut. */
function shownKey(key: string): string {
  const shown = key.length > MAX_KEY_LENGTH ? `${key.slice(0, MAX_KEY_LENGTH)}...` : key;
  if (IDENTIFIER.test(shown)) return shown;
  return JSON.stringify(shown).replace(
    UNPRINTABLE,
    character => `\\u${character.charCodeAt(0).toString(16).padStart(4, '0')}`,
  );
}

/**
 * The text of a place in a value, as class-validator and routing-controllers write one, such as `shapes[1].kind` or
 * `notes["a b"]`: a position in brackets, an identifier after a dot, and any other key quoted. A key is cut at 100
 * characters.
 *
 * @param path - The keys that lead to the place, the outermost first. A number is a position.
 */
export function placeText(path: readonly (string | number)[]): string {
  let text = '';
  for (const key of path) {
    if (typeof key === 'number') text += `[${String(key)}]`;
    else {
      const shown = shownKey(key);
      if (text === '') text = shown;
      else text += shown.startsWith('"') ? `[${shown}]` : `.${shown}`;
    }
  }
  return text;
}
