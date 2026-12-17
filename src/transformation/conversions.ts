/**
 * A decimal number: an optional sign, digits, an optional fraction and an optional exponent. No blanks, no hexadecimal,
 * binary or octal prefixes, no `Infinity` and no `NaN`.
 */
const DECIMAL = /^[+-]?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/;

/**
 * A date-time of RFC 3339 (section 5.6): a full date, `T`, a full time and an offset, `Z` or `+hh:mm` or `-hh:mm`. The
 * `T` and the `Z` may be lowercase, as the RFC allows.
 */
const DATE_TIME = /^(\d{4})-(\d{2})-(\d{2})[Tt](\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?(?:[Zz]|([+-])(\d{2}):(\d{2}))$/;

/**
 * The classes whose conversions are strict: `Number`, `Boolean` and `Date`.
 */
export type StrictTarget = NumberConstructor | BooleanConstructor | DateConstructor;

/**
 * Tells the classes whose conversions are strict.
 */
export function isStrictTarget(type: unknown): type is StrictTarget {
  return type === Number || type === Boolean || type === Date;
}

/**
 * The date of a date-time of RFC 3339 with an offset whose fields are a real date and time: a month from 01 to 12, a
 * day that the month has, an hour up to 23 and minutes and seconds up to 59, which leaves leap seconds out. The
 * fraction keeps its milliseconds. Undefined for any other string.
 */
function parseDateTime(text: string): Date | undefined {
  const match = DATE_TIME.exec(text);
  if (match === null) return undefined;
  const field = (index: number): number => Number(match[index] ?? 0);
  const [year, month, day, hour, minute, second] = [
    field(1),
    field(2),
    field(3),
    field(4),
    field(5),
    field(6),
  ] as const;
  const milliseconds = Number(`${match[7] ?? ''}000`.slice(0, 3));
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  date.setUTCHours(hour, minute, second, milliseconds);
  // A field out of its range, such as February 30 or 24:00, moves the date: its fields then differ from the text.
  const fieldsRoundTrip =
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day &&
    date.getUTCHours() === hour &&
    date.getUTCMinutes() === minute &&
    date.getUTCSeconds() === second;
  if (!fieldsRoundTrip || field(9) > 23 || field(10) > 59) return undefined;
  const offsetMinutes = (match[8] === '-' ? -1 : 1) * (field(9) * 60 + field(10));
  return new Date(date.getTime() - offsetMinutes * 60_000);
}

/**
 * Converts a value to a string with `String()`, for `@Type(() => String)` and implicit conversion. Undefined when
 * `String()` throws, as it does on an object whose `toString` and `valueOf` give no primitive, such as the
 * `{ "toString": null }` that a JSON body can hold.
 */
export function convertToString(value: unknown): string | undefined {
  try {
    return String(value);
  } catch {
    return undefined;
  }
}

/**
 * Converts a value that is not an object to a `Number`, a `Boolean` or a `Date`, for `@Type` and implicit conversion.
 * The conversions are strict:
 *
 * - a number comes from a finite number, or from a string holding a finite decimal number;
 * - a boolean comes from `true`, `false`, `1`, `0`, `'true'`, `'false'`, `'1'` and `'0'`;
 * - a date comes from a date-time of RFC 3339 with an offset whose fields are a real date and time, such as
 *   `2026-12-16T10:00:00Z`, or from a finite number of milliseconds since 1970 within the range of dates.
 *
 * Any other value is returned as it is, for the validation to reject.
 */
export function convertValue(type: StrictTarget, value: unknown): unknown {
  if (type === Boolean) {
    if (value === true || value === 1 || value === 'true' || value === '1') return true;
    if (value === false || value === 0 || value === 'false' || value === '0') return false;
    return value;
  }
  if (type === Number) {
    const number = typeof value === 'string' && DECIMAL.test(value) ? Number(value) : NaN;
    return Number.isFinite(number) ? number : value;
  }
  if (typeof value === 'string') return parseDateTime(value) ?? value;
  if (typeof value !== 'number' || !Number.isFinite(value)) return value;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date;
}
