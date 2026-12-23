import { instanceToPlain, plainToInstance, Type } from '../../src/index';

class Values {
  @Type(() => Boolean)
  flag: unknown;

  @Type(() => Number)
  count: unknown;

  @Type(() => BigInt)
  id: unknown;

  @Type(() => Date)
  at: unknown;

  @Type(() => String)
  name: unknown;

  @Type(() => URL)
  link: unknown;
}

function convert(property: keyof Values, value: unknown): unknown {
  return plainToInstance(Values, { [property]: value })[property];
}

/** The time of a date-time in UTC, in milliseconds since 1970. */
function utc(...fields: [number, number, number, number?, number?, number?, number?]): number {
  return Date.UTC(...fields);
}

// Strings, booleans, numbers, bigints, dates and URLs come only from values that hold one without doubt: any other
// value is left as it is, for the validation to reject.
describe('strict conversions', () => {
  describe('to Boolean', () => {
    it.each([
      [true, true],
      [false, false],
      ['true', true],
      ['false', false],
      [1, true],
      [0, false],
      ['1', true],
      ['0', false],
    ])('converts %p to %p', (value, expected) => {
      expect(convert('flag', value)).toBe(expected);
    });

    it.each([
      ['yes'],
      ['no'],
      ['TRUE'],
      ['False'],
      [' true'],
      ['false '],
      [''],
      ['on'],
      ['01'],
      [2],
      [-1],
      [0.5],
      [NaN],
    ])('leaves %p as it is', value => {
      expect(convert('flag', value)).toBe(value);
    });
  });

  describe('to Number', () => {
    it.each([
      [42, 42],
      [-1.5, -1.5],
      ['42', 42],
      ['-1.5', -1.5],
      ['+3', 3],
      ['007', 7],
      ['1e3', 1000],
      ['1.5E-2', 0.015],
      ['0', 0],
    ])('converts %p to %p', (value, expected) => {
      expect(convert('count', value)).toBe(expected);
    });

    it.each([
      [''],
      [' '],
      [' 42'],
      ['42 '],
      ['4 2'],
      ['0x10'],
      ['0b1'],
      ['0o7'],
      ['Infinity'],
      ['-Infinity'],
      ['NaN'],
      ['1e400'],
      ['.5'],
      ['5.'],
      ['1,000'],
      ['1_000'],
      ['١٢'],
      [true],
      [false],
      [Infinity],
      [-Infinity],
      [NaN],
    ])('leaves %p as it is', value => {
      expect(convert('count', value)).toBe(value);
    });
  });

  describe('to BigInt', () => {
    it.each([
      [12n, 12n],
      ['12', 12n],
      ['+12', 12n],
      ['-12', -12n],
      ['007', 7n],
      ['0', 0n],
      ['-0', 0n],
      ['9007199254740993123', 9007199254740993123n],
      [12, 12n],
      [-12, -12n],
      [-0, 0n],
      [Number.MAX_SAFE_INTEGER, 9007199254740991n],
      [Number.MIN_SAFE_INTEGER, -9007199254740991n],
    ])('converts %p to %p', (value, expected) => {
      expect(convert('id', value)).toBe(expected);
    });

    // BigInt() makes 0n of the empty string, 31n of '0x1f' and 1n of true, and cuts the blanks.
    it.each([
      [''],
      [' '],
      [' 5 '],
      ['5\n'],
      ['0x1f'],
      ['0b1'],
      ['0o7'],
      ['1.0'],
      ['1.'],
      ['1e3'],
      ['5n'],
      ['1_000'],
      ['1,000'],
      ['+'],
      ['--5'],
      ['٣'],
      ['Infinity'],
      [Number.MAX_SAFE_INTEGER + 1],
      [Number.MIN_SAFE_INTEGER - 1],
      [1.5],
      [NaN],
      [Infinity],
      [true],
      [false],
    ])('leaves %p as it is', value => {
      expect(convert('id', value)).toBe(value);
    });
  });

  describe('to Date', () => {
    it.each([
      ['2026-12-16T10:00:00Z', utc(2026, 11, 16, 10)],
      ['2026-12-16t10:00:00z', utc(2026, 11, 16, 10)],
      ['2026-12-16T10:00:00.5Z', utc(2026, 11, 16, 10, 0, 0, 500)],
      ['2026-12-16T10:00:00.123456Z', utc(2026, 11, 16, 10, 0, 0, 123)],
      ['2026-12-16T10:00:00+05:30', utc(2026, 11, 16, 4, 30)],
      ['2026-12-16T10:00:00-03:30', utc(2026, 11, 16, 13, 30)],
      ['2026-12-16T10:00:00-00:00', utc(2026, 11, 16, 10)],
      ['2026-12-31T23:30:00-01:00', utc(2027, 0, 1, 0, 30)],
      ['2024-02-29T23:59:59Z', utc(2024, 1, 29, 23, 59, 59)],
      ['0099-01-01T00:00:00Z', Date.parse('0099-01-01T00:00:00.000Z')],
      [0, 0],
      [-1, -1],
      [1765879200000, 1765879200000],
      [8.64e15, 8.64e15],
    ])('converts %p to the date of %p', (value, time) => {
      const date = convert('at', value);

      expect(date).toBeInstanceOf(Date);
      expect((date as Date).getTime()).toBe(time);
    });

    it.each([
      ['2026-12-16'],
      ['2026-12-16T10:00:00'],
      ['2026-12-16T10:00Z'],
      ['2026-12-16 10:00:00Z'],
      ['2026-12-16T10:00:00 Z'],
      ['2026-12-16T10:00:00.Z'],
      ['2026-12-16T10:00:00+0530'],
      ['2026-12-16T10:00:00+05'],
      ['+002026-12-16T10:00:00Z'],
      ['2026-02-30T10:00:00Z'],
      ['2025-02-29T00:00:00Z'],
      ['2026-13-01T00:00:00Z'],
      ['2026-00-10T00:00:00Z'],
      ['2026-12-00T00:00:00Z'],
      ['2026-12-16T24:00:00Z'],
      ['2026-12-16T23:60:00Z'],
      ['2026-12-31T23:59:60Z'],
      ['2026-12-16T10:00:60Z'],
      ['2026-12-16T10:00:00+24:00'],
      ['2026-12-16T10:00:00+05:60'],
      ['2026-12-16T10:00:00Zjunk'],
      ['2026-12-16T10:00:00+05:30x'],
      ['Wed Dec 16 2026 10:00:00 GMT+0000'],
      ['12/16/2026'],
      ['not a date'],
      [''],
      [8.64e15 + 1],
      [Infinity],
      [NaN],
      [true],
    ])('leaves %p as it is', value => {
      expect(convert('at', value)).toBe(value);
    });

    it('copies a Date', () => {
      const date = new Date(utc(2026, 11, 16));
      const copy = convert('at', date);

      expect(copy).toEqual(date);
      expect(copy).not.toBe(date);
    });
  });

  describe('to String', () => {
    it.each([
      ['text', 'text'],
      ['', ''],
      [42, '42'],
      [-1.5, '-1.5'],
      [-0, '0'],
      [1e21, '1e+21'],
      [10n, '10'],
      [true, 'true'],
      [false, 'false'],
    ])('converts %p to %p', (value, expected) => {
      expect(convert('name', value)).toBe(expected);
    });

    it.each([[NaN], [Infinity], [-Infinity], [Symbol('name')], [() => 'name']])('leaves %p as it is', value => {
      expect(convert('name', value)).toBe(value);
    });

    it('keeps an instance of a class without decorators as it is, never as text', () => {
      class Person {
        name = 'Ada';

        toString(): string {
          return this.name;
        }
      }
      const person = new Person();

      expect(convert('name', person)).toBe(person);
    });

    it.each([['{"toString":null}'], ['{"toString":"x","valueOf":1}'], ['{"toString":{},"valueOf":[]}']])(
      'copies the object of %s as an object without a class, whatever its toString and valueOf',
      json => {
        const object = JSON.parse(json) as object;
        const result = convert('name', object);

        expect(result).toEqual(object);
        expect(result).not.toBe(object);
        expect(Object.getPrototypeOf(result)).toBe(Object.prototype);
      },
    );
  });

  describe('to URL', () => {
    it.each([
      ['https://example.com/a?b=c#d', 'https://example.com/a?b=c#d'],
      ['HTTPS://EXAMPLE.COM', 'https://example.com/'],
      ['mailto:ada@example.com', 'mailto:ada@example.com'],
      ['urn:isbn:0451450523', 'urn:isbn:0451450523'],
    ])('converts %p to the URL %p', (value, href) => {
      const url = convert('link', value);

      expect(url).toBeInstanceOf(URL);
      expect((url as URL).href).toBe(href);
    });

    it.each([
      ['/a/b'],
      ['example.com'],
      ['//example.com/a'],
      ['https://'],
      ['http://exa mple.com'],
      [''],
      [42],
      [true],
    ])('leaves %p, which no URL is made of without a base, as it is', value => {
      expect(convert('link', value)).toBe(value);
    });

    it('copies a URL', () => {
      const link = new URL('https://example.com/a');
      const copy = convert('link', link);

      expect(copy).toBeInstanceOf(URL);
      expect(copy).not.toBe(link);
      expect((copy as URL).href).toBe(link.href);
    });

    it('converts a string into a subclass of URL, copies a URL into it, and never calls its constructor with nothing', () => {
      class Link extends URL {}
      class Bookmark {
        @Type(() => Link)
        link: unknown;
      }
      const convertLink = (value: unknown): unknown => plainToInstance(Bookmark, { link: value }).link;

      for (const [value, href] of [
        ['https://example.com/a', 'https://example.com/a'],
        [new URL('https://example.com/b'), 'https://example.com/b'],
        [new Link('https://example.com/c'), 'https://example.com/c'],
      ] as const) {
        const url = convertLink(value);

        expect(url).toBeInstanceOf(Link);
        expect(url).not.toBe(value);
        expect((url as Link).href).toBe(href);
      }
      expect(convertLink('/a/b')).toBe('/a/b');
      expect(convertLink({ href: 'https://example.com/' })).toStrictEqual({ href: 'https://example.com/' });
    });

    it('tells the strings with the constructor where the platform has no URL.canParse', () => {
      const canParse = Object.getOwnPropertyDescriptor(URL, 'canParse') as PropertyDescriptor;
      Object.defineProperty(URL, 'canParse', { ...canParse, value: undefined });
      try {
        expect((convert('link', 'https://example.com/') as URL).href).toBe('https://example.com/');
        expect(convert('link', '/a/b')).toBe('/a/b');
      } finally {
        Object.defineProperty(URL, 'canParse', canParse);
      }
    });
  });

  it.each([
    ['flag', { value: true }],
    ['count', { value: 1 }],
    ['id', { value: 1 }],
    ['at', { time: 0 }],
    ['name', { first: 'Ada' }],
    ['link', { href: 'https://example.com/' }],
  ] as const)('copies an object given to %s as an object without a class', (property, object) => {
    const result = convert(property, object);

    expect(result).toEqual(object);
    expect(result).not.toBe(object);
    expect(Object.getPrototypeOf(result)).toBe(Object.prototype);
  });

  it.each([
    ['flag', new Boolean(true)],
    ['count', new Number(5)],
    ['id', Object(5n) as object],
    ['at', new Number(7)],
    ['name', new String('Ada')],
    ['link', new String('https://example.com/')],
  ] as const)(
    'copies an object that wraps a primitive, given to %s, with the primitive it holds',
    (property, wrapper) => {
      const result = convert(property, wrapper) as object;

      expect(result).not.toBe(wrapper);
      expect(Object.getPrototypeOf(result)).toBe(Object.getPrototypeOf(wrapper));
      expect(result.valueOf()).toBe(wrapper.valueOf());
    },
  );

  it('copies a Date given to Number, BigInt, Boolean, String or URL, which is none of these', () => {
    const date = new Date(utc(2026, 11, 16));

    for (const property of ['count', 'id', 'flag', 'name', 'link'] as const) {
      const copy = convert(property, date);
      expect(copy).toEqual(date);
      expect(copy).not.toBe(date);
    }
  });

  it('converts the value of a promise once it resolves, to each of these classes', async () => {
    const count = convert('count', Promise.resolve('42'));
    const id = convert('id', Promise.resolve('42'));
    const flag = convert('flag', Promise.resolve('true'));
    const at = convert('at', Promise.resolve('2026-12-16T10:00:00Z'));
    const name = convert('name', Promise.resolve(7));
    const link = convert('link', Promise.resolve('https://example.com/'));

    expect(count).toBeInstanceOf(Promise);
    await expect(count).resolves.toBe(42);
    await expect(id).resolves.toBe(42n);
    await expect(flag).resolves.toBe(true);
    await expect(at).resolves.toEqual(new Date(utc(2026, 11, 16, 10)));
    await expect(name).resolves.toBe('7');
    await expect(link).resolves.toEqual(new URL('https://example.com/'));
  });

  it.each([['flag'], ['count'], ['id'], ['at'], ['name'], ['link']] as const)(
    'keeps null and undefined given to %s',
    property => {
      expect(convert(property, null)).toBeNull();
      expect(convert(property, undefined)).toBeUndefined();
    },
  );

  it('converts each element of an array, and leaves the ones it cannot convert', () => {
    expect(convert('count', ['1', 'x', 2])).toEqual([1, 'x', 2]);
    expect(convert('id', ['1', 'x', 2])).toEqual([1n, 'x', 2n]);
    expect(convert('flag', ['true', 'yes'])).toEqual([true, 'yes']);
    expect(convert('name', ['a', 1, NaN, ['b', 2]])).toEqual(['a', '1', NaN, ['b', '2']]);
    expect(convert('link', ['https://example.com/', '/a'])).toEqual([new URL('https://example.com/'), '/a']);
  });

  it('converts the values of an instance to a plain object the same way', () => {
    const values = Object.assign(new Values(), {
      flag: '0',
      count: '12.5',
      id: 7,
      at: '2026-12-16',
      name: 5,
      link: 'x',
    });
    const plain = { flag: false, count: 12.5, id: '7', at: '2026-12-16', name: '5', link: 'x' };

    expect(instanceToPlain(values)).toEqual(plain);
    expect(instanceToPlain(Object.assign(new Values(), { id: ['+7', '7.0'] }))).toEqual({ id: ['7', '7.0'] });
  });

  it('converts the values given to plainToInstance with a built-in class the same way', () => {
    expect(plainToInstance(Number, '42')).toBe(42);
    expect(plainToInstance(Number, 'forty-two')).toBe('forty-two');
    expect(plainToInstance(Boolean, 'false')).toBe(false);
    expect(plainToInstance(Date, '2026-12-16')).toBe('2026-12-16');
    expect(plainToInstance(Number, ['1', 'x'])).toEqual([1, 'x']);
    expect(plainToInstance(String, 5)).toBe('5');
    expect(plainToInstance(String, Symbol.iterator)).toBe(Symbol.iterator);
    expect(plainToInstance(String, JSON.parse('{"toString":null}') as object)).toEqual({ toString: null });
    expect(plainToInstance(String, new Date(0))).toEqual(new Date(0));
  });
});
