import type { AnyClass, ConversionTarget } from '../interfaces/index.js';
import { classOf } from '../utils/index.js';
import {
  type DateClass,
  isDateClass,
  isURLClass,
  NodeBuffer,
  URLClass,
  type URLConstructor,
} from './built-in-values.js';

/**
 * A decimal number: an optional sign, digits, an optional fraction and an optional exponent. No blanks, no hexadecimal,
 * binary or octal prefixes, no `Infinity` and no `NaN`.
 */
const DECIMAL = /^[+-]?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/;

/** An integer in decimal digits, however many: `BigInt` also takes blanks, prefixes and the empty string. */
const INTEGER = /^[+-]?\d+$/;

/**
 * A date-time of RFC 3339 (section 5.6): a full date, `T`, a full time and an offset, `Z` or `+hh:mm` or `-hh:mm`. The
 * `T` and the `Z` may be lowercase, as the RFC allows.
 */
const DATE_TIME = /^(\d{4})-(\d{2})-(\d{2})[Tt](\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?(?:[Zz]|([+-])(\d{2}):(\d{2}))$/;

/**
 * The classes whose conversions are strict: `String`, `Number`, `Boolean`, `BigInt`, `Date` and its subclasses, and
 * `URL` and its subclasses.
 */
export type StrictTarget =
  StringConstructor | NumberConstructor | BooleanConstructor | BigIntConstructor | DateClass | URLConstructor;

/**
 * Tells the classes whose conversions are strict.
 *
 * @param toPlain - Whether the conversion is to a plain value: an instance of a subclass of `Date` or `URL` is none, so
 * these are then none of the classes.
 */
export function isStrictTarget(type: unknown, toPlain = false): type is StrictTarget {
  if (typeof type !== 'function') return false;
  if (type === String || type === Number || type === Boolean || type === BigInt) return true;
  if (type === Date || type === URLClass) return true;
  if (toPlain) return false;
  // One read of the prototype for both kinds of subclasses: the transformations ask about every class they meet.
  const prototype: unknown = type.prototype;
  return prototype instanceof Date || (URLClass !== undefined && prototype instanceof URLClass);
}

/**
 * Tells whether `plainToInstance` converts primitive values into instances of a class: the strict targets and `Buffer`
 * do. The instances of the other classes are objects, made from objects only.
 */
export function isConversionTarget(cls: unknown): cls is ConversionTarget {
  return isStrictTarget(cls) || (cls !== undefined && cls === NodeBuffer);
}

/**
 * The time value of a date, whatever its class makes of `getTime` and `valueOf`.
 */
function timeOf(date: Date): number {
  try {
    return Date.prototype.getTime.call(date);
  } catch {
    // A proxy has no time value of its own, but may give the methods of the date it stands for.
    return date.valueOf();
  }
}

/**
 * The date that a class makes of a time value. The class may change it, as one of whole days moves it to the start of
 * its day; undefined when it makes an invalid date of it, as a class whose constructor takes a year does.
 */
function makeDate(cls: DateClass, time: number): Date | undefined {
  const date = new cls(time);
  return Number.isNaN(timeOf(date)) ? undefined : date;
}

/**
 * The error of a class whose constructor makes another date or URL than the instance being copied: without it, the
 * copy would be another date or URL with no sign of it.
 */
function changedCopyError(cls: AnyClass, part: string, base: string): TypeError {
  return new TypeError(
    `The constructor of ${cls.name} gave the copy of an instance another ${part}: it must take the ${part} as its ` +
      `first argument and keep it, as that of ${base} does. @Type(() => ${base}) on the property gives a ${base} instead.`,
  );
}

function copyDate(value: Date, target: unknown, toPlain: boolean): Date {
  const time = timeOf(value);
  if (toPlain) return new Date(time);
  // Most dates are of Date itself. Their prototype is read after the time value, which tells the engine what they are.
  const isOfDate = Object.getPrototypeOf(value) === Date.prototype;
  if (isOfDate && (target === Date || !isDateClass(target))) return new Date(time);
  const ownClass = classOf(value);
  const converted = target !== ownClass && isDateClass(target) ? makeDate(target, time) : undefined;
  if (converted !== undefined) return converted;
  const cls = isDateClass(ownClass) ? ownClass : Date;
  const copy = new cls(time);
  // Object.is, for the time value of an invalid date is NaN.
  if (Object.is(timeOf(copy), time)) return copy;
  throw changedCopyError(cls, 'time value', 'Date');
}

function copyURL(base: URLConstructor, value: URLConstructor['prototype'], target: unknown, toPlain: boolean): object {
  const { href } = value;
  if (toPlain) return new base(href);
  const ownClass = classOf(value);
  if (target !== ownClass && isURLClass(target)) return new target(href);
  const cls = isURLClass(ownClass) ? ownClass : base;
  const copy = new cls(href);
  // URL itself reads a few hrefs that its setters make, such as file://localhost/a, as another one: file:///a.
  if (copy.href === href || copy.href === new base(href).href) return copy;
  throw changedCopyError(cls, 'href', 'URL');
}

/**
 * The copy of a date or a URL, which the constructor of its class makes from its time value or its `href`; or, with
 * another class of its kind as the target, what that class makes of them. A date that the target makes an invalid date
 * of keeps its class, as a string that a conversion does not take stays as it is: the validation can reject it. A
 * plain value is always a `Date` or a `URL`. Anything else gives undefined.
 *
 * @param value - The object to copy.
 * @param target - The class that the place of the value gives, if any: of `@Type`, of `targetMaps`, of the declared
 * type, or the one given to `plainToInstance`.
 * @param toPlain - Whether the copy is a plain value.
 */
export function copyDateOrURL(value: object, target: unknown, toPlain: boolean): object | undefined {
  if (value instanceof Date) return copyDate(value, target, toPlain);
  if (URLClass === undefined || !(value instanceof URLClass)) return undefined;
  return copyURL(URLClass, value, target, toPlain);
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
 * The date of a date-time of RFC 3339, or of a finite number of milliseconds since 1970, which the class, `Date` or a
 * subclass of it, makes from its time value; else, or when the class makes an invalid date of it, the value itself.
 */
function toDate(date: DateClass, value: unknown): unknown {
  let parsed: Date | undefined;
  if (typeof value === 'string') parsed = parseDateTime(value);
  else if (typeof value === 'number' && Number.isFinite(value)) parsed = new Date(value);
  if (parsed === undefined || Number.isNaN(parsed.getTime())) return value;
  return date === Date ? parsed : (makeDate(date, parsed.getTime()) ?? value);
}

/**
 * The URL of a string that the class, `URL` or a subclass of it, parses without a base, which `URL.canParse` tells;
 * else the value itself. Where the platform lacks `URL.canParse`, the constructor tells it by throwing.
 */
function toURL(url: URLConstructor, value: unknown): unknown {
  if (typeof value !== 'string') return value;
  if (typeof url.canParse === 'function') return url.canParse(value) ? new url(value) : value;
  try {
    return new url(value);
  } catch {
    return value;
  }
}

/**
 * The bigint that a string of decimal digits with an optional sign, or a safe integer, holds; any other value as it is.
 * So stays a string of more digits than a bigint of the engine can have, for which `BigInt` throws.
 */
function toBigInt(value: unknown): unknown {
  const isInteger = typeof value === 'string' ? INTEGER.test(value) : Number.isSafeInteger(value);
  if (!isInteger) return value;
  try {
    return BigInt(value as string | number);
  } catch {
    return value;
  }
}

/**
 * Converts a value that is not an object to a `String`, a `Number`, a `Boolean`, a `BigInt`, a `Date` or a `URL`, or an
 * instance of a subclass of `Date` or `URL`, for `@Type`, implicit conversion and the classes given to
 * `plainToInstance`. The conversions are strict:
 *
 * - a string comes from a string, a finite number, a bigint or a boolean, with `String()`;
 * - a number comes from a finite number, or from a string holding a finite decimal number;
 * - a bigint comes from a bigint, from a string of decimal digits with an optional sign, or from a safe integer;
 * - a boolean comes from `true`, `false`, `1`, `0`, `'true'`, `'false'`, `'1'` and `'0'`;
 * - a date, or an instance of a subclass of `Date`, comes from a date-time of RFC 3339 with an offset whose fields are
 *   a real date and time, such as `2026-12-16T10:00:00Z`, or from a finite number of milliseconds since 1970 within the
 *   range of dates: the constructor of the class receives its time value, and must not make an invalid date of it;
 * - a URL, or an instance of a subclass of `URL`, comes from a string that `URL.canParse` accepts without a base: the
 *   constructor of the class receives the string.
 *
 * Any other value, such as a symbol, a function, `NaN` or an infinity, is returned as it is, for the validation to
 * reject.
 */
export function convertValue(type: StrictTarget, value: unknown): unknown {
  if (type === String) {
    const primitive = ['string', 'bigint', 'boolean'].includes(typeof value) || Number.isFinite(value);
    return primitive ? String(value) : value;
  }
  if (type === Boolean) {
    if (value === true || value === 1 || value === 'true' || value === '1') return true;
    if (value === false || value === 0 || value === 'false' || value === '0') return false;
    return value;
  }
  if (type === Number) {
    const number = typeof value === 'string' && DECIMAL.test(value) ? Number(value) : NaN;
    return Number.isFinite(number) ? number : value;
  }
  if (type === BigInt) return toBigInt(value);
  return isDateClass(type) ? toDate(type, value) : toURL(type as URLConstructor, value);
}
