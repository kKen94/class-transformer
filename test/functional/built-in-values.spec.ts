import { instanceToInstance, instanceToPlain, plainToInstance, Type } from '../../src/index';

class Bookmark {
  link?: URL;
  pattern?: RegExp;
  at?: unknown;
}

const transforms = [
  ['instanceToPlain', (value: Bookmark) => instanceToPlain(value) as Bookmark],
  ['instanceToInstance', (value: Bookmark) => instanceToInstance(value)],
  ['plainToInstance', (value: Bookmark) => plainToInstance(Bookmark, { ...value })],
] as const;

// Temporal ships with Node.js 26: on older versions its tests are skipped.
const Temporal = (globalThis as { Temporal?: Record<string, any> }).Temporal;
const describeWithTemporal = Temporal ? describe : describe.skip;

// URL, RegExp and the values of Temporal keep their meaning, which their properties do not hold
// (typestack/class-transformer#1858).
describe('built-in values', () => {
  it.each(transforms)('%s copies a URL', (_name, transform) => {
    const link = new URL('https://example.com/a?b=c#d');

    const result = transform(Object.assign(new Bookmark(), { link }));

    expect(result.link).toBeInstanceOf(URL);
    expect(result.link).not.toBe(link);
    expect(result.link?.href).toBe('https://example.com/a?b=c#d');
  });

  it.each(transforms)('%s copies a RegExp with its flags, from the start of the matching', (_name, transform) => {
    const pattern = /a+/gi;
    pattern.lastIndex = 2;

    const result = transform(Object.assign(new Bookmark(), { pattern }));

    expect(result.pattern).toBeInstanceOf(RegExp);
    expect(result.pattern).not.toBe(pattern);
    expect(result.pattern?.source).toBe('a+');
    expect(result.pattern?.flags).toBe('gi');
    expect(result.pattern?.lastIndex).toBe(0);
  });

  it.each(transforms)('%s copies an object that wraps a primitive, with the primitive it holds', (_name, transform) => {
    const wrappers: object[] = [new Boolean(true), new Boolean(false), new Number(5), new String('ab')];
    wrappers.push(Object(Symbol.for('key')) as object);
    // instanceToPlain writes the text of a bigint (bigint-values.spec.ts).
    if (transform !== transforms[0][1]) wrappers.push(Object(5n) as object);

    for (const at of wrappers) {
      const result = transform(Object.assign(new Bookmark(), { at })).at as object;

      expect(result).not.toBe(at);
      expect(Object.getPrototypeOf(result)).toBe(Object.getPrototypeOf(at));
      expect(result.valueOf()).toBe(at.valueOf());
    }
  });

  it('@Type(() => URL) makes a URL of a string that holds one, and never calls new URL() with an object', () => {
    class Link {
      @Type(() => URL)
      href: unknown;
    }

    expect(plainToInstance(Link, { href: 'https://example.com/' }).href).toEqual(new URL('https://example.com/'));
    expect(plainToInstance(Link, { href: {} }).href).toEqual({});
    expect(plainToInstance(Link, { href: [] }).href).toEqual([]);
  });

  it('walks an object that inherits from Number without holding a number, as any other object', () => {
    const at = Object.assign(Object.create(Number.prototype) as object, { digits: 3 });

    expect(instanceToPlain(Object.assign(new Bookmark(), { at })).at).toStrictEqual({ digits: 3 });
  });

  it.each(transforms)('%s keeps a value tagged as one of Temporal, as a polyfill makes', (_name, transform) => {
    class PlainDate {
      readonly day = 1;

      get [Symbol.toStringTag]() {
        return 'Temporal.PlainDate';
      }
    }
    const at = new PlainDate();

    expect(transform(Object.assign(new Bookmark(), { at })).at).toBe(at);
  });

  describeWithTemporal('of Temporal', () => {
    it.each(transforms)('%s keeps a value of Temporal, which is immutable', (_name, transform) => {
      const values: unknown[] = [
        Temporal?.Instant.from('2026-12-16T10:00:00Z'),
        Temporal?.PlainDate.from('2026-12-16'),
        Temporal?.ZonedDateTime.from('2026-12-16T10:00:00[Europe/Rome]'),
        Temporal?.Duration.from({ hours: 1 }),
      ];

      for (const at of values) {
        expect(transform(Object.assign(new Bookmark(), { at })).at).toBe(at);
      }
    });
  });
});
