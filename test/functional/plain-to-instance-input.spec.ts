import {
  ClassTransformer,
  plainToInstance,
  plainToInstanceAsync,
  TransformationError,
  TransformPlainToInstance,
  Type,
} from '../../src/index';

class User {
  name: string;
}

function user(name: string): User {
  return Object.assign(new User(), { name });
}

// An instance of a class whose instances are objects is made from an object: plainToInstance throws on any other
// value instead of returning it under the type of the instance (typestack/class-transformer#325).
describe('the value given to plainToInstance', () => {
  it.each<[string, unknown]>([
    ['a string', 'Ana'],
    ['a number', 5],
    ['a boolean', true],
    ['a bigint', 5n],
    ['a symbol', Symbol('user')],
    ['a function', () => ({ name: 'Ana' })],
  ])('throws a TransformationError on %s', (_name, value) => {
    expect(() => plainToInstance(User, value as object)).toThrow(TransformationError);
  });

  it('throws an error that names the class and the type of the value, never the value', () => {
    expect(() => plainToInstance(User, 'secret' as unknown as object)).toThrow(
      new TransformationError('must be an object, not a string, to become an instance of User'),
    );
  });

  it('throws an error that names an anonymous class as a class', () => {
    const anonymous = (() => class {})();

    expect(() => plainToInstance(anonymous, 5 as unknown as object)).toThrow(
      'The value must be an object, not a number, to become an instance of a class',
    );
  });

  it('throws an error that says where an array holds a value that is not an object', () => {
    expect(() => plainToInstance(User, [{ name: 'Ana' }, 'Bob'])).toThrow(
      new TransformationError('must be an object, not a string, to become an instance of User', { path: [1] }),
    );
    expect(() => plainToInstance(User, [[{ name: 'Ana' }], [1]])).toThrow('[1][0] must be an object, not a number');
  });

  it('returns null and undefined as they are, also in an array', () => {
    expect(plainToInstance(User, null)).toBeNull();
    expect(plainToInstance(User, undefined)).toBeUndefined();
    expect(plainToInstance(User, [null, undefined, { name: 'Ana' }])).toEqual([null, undefined, user('Ana')]);
  });

  it('makes an array of instances of the elements of a Set', () => {
    expect(plainToInstance(User, new Set([{ name: 'Ada' }]))).toStrictEqual([user('Ada')]);
  });

  it('throws on a Map, whose entries could be the properties of an instance or instances', () => {
    const map = new Map([['name', 'Ada']]);

    expect(() => plainToInstance(User, map)).toThrow(
      new TransformationError('must be an object, not a Map, to become an instance of User'),
    );
    expect(() => plainToInstance(User, [map])).toThrow('[0] must be an object, not a Map');
    expect(plainToInstance(User, Object.fromEntries(map))).toStrictEqual(user('Ada'));
    expect(plainToInstance(Object, map)).toStrictEqual(map);
  });

  it('copies a built-in value as it copies one held by a property, whatever the class', () => {
    class Order {
      @Type(() => User)
      customer: User;
    }
    const date = new Date(0);
    const pattern = /a+/g;

    const fromDate: unknown = plainToInstance(User, date);
    const fromPattern: unknown = plainToInstance(User, [pattern])[0];

    expect(fromDate).toBeInstanceOf(Date);
    expect(fromDate).toEqual(date);
    expect(fromDate).not.toBe(date);
    expect(fromPattern).toEqual(pattern);
    expect(plainToInstance(Order, { customer: date }).customer).toEqual(date);
  });

  it('leaves to the validation the values of the properties that are not objects', () => {
    class Order {
      @Type(() => User)
      customer: User;
    }

    expect(plainToInstance(Order, { customer: 'Ana' }).customer).toBe('Ana');
  });

  it('never calls a function that the value holds (typestack/class-transformer#596)', () => {
    const name = jest.fn(() => 'called');

    const result = plainToInstance(User, { name } as unknown as User);

    expect(result.name).toBe(name);
    expect(name).not.toHaveBeenCalled();
  });

  it('is converted into String, Number, Boolean, BigInt, Date, URL and Buffer', () => {
    expect(plainToInstance(String, 5)).toBe('5');
    expect(plainToInstance(Number, '5')).toBe(5);
    expect(plainToInstance(BigInt, '5')).toBe(5n);
    expect(plainToInstance(Boolean, 1)).toBe(true);
    expect(plainToInstance(Date, 0)).toEqual(new Date(0));
    expect(plainToInstance(URL, 'https://example.com/a')).toEqual(new URL('https://example.com/a'));
    expect(plainToInstance(Buffer, 'abc')).toEqual(Buffer.from('abc'));
    expect(plainToInstance(Number, ['1', '2'])).toEqual([1, 2]);
  });

  describe('with URL, which converts values as Date does', () => {
    class Link extends URL {}
    class Moment extends Date {}

    it('makes a URL of a string that URL.canParse accepts without a base, and copies a URL, as Date does', () => {
      const url = new URL('https://example.com/b');
      const date = new Date(0);

      const fromString = plainToInstance(URL, 'https://example.com/a?b=c');
      const fromURL = plainToInstance(URL, url);
      const fromDate = plainToInstance(Date, date);

      expect(fromString).toBeInstanceOf(URL);
      expect((fromString as URL).href).toBe('https://example.com/a?b=c');
      expect(fromURL).toBeInstanceOf(URL);
      expect(fromURL).not.toBe(url);
      expect((fromURL as URL).href).toBe(url.href);
      expect(fromDate).toEqual(date);
      expect(fromDate).not.toBe(date);
    });

    it.each<[string, unknown]>([
      ['a relative address', '/a/b'],
      ['a string that is no URL', 'not a url'],
      ['the empty string', ''],
      ['a number', 42],
      ['a boolean', true],
    ])('leaves %s as it is', (_name, value) => {
      expect(plainToInstance(URL, value)).toBe(value);
      expect(plainToInstance(Link, value)).toBe(value);
    });

    it('copies an object that is no URL as an object without a class, as Date does, for the validation to reject', () => {
      for (const cls of [URL, Link, Date, Moment]) {
        const plain = { href: 'https://example.com/' };
        const copy = plainToInstance(cls, plain);

        expect(copy).toStrictEqual(plain);
        expect(copy).not.toBe(plain);
      }
    });

    it('makes an instance of a subclass of URL of a string or a URL, and a URL of an instance of one, as Date does', () => {
      const link = new Link('https://example.com/c');

      const fromString = plainToInstance(Link, 'https://example.com/a');
      const fromURL = plainToInstance(Link, new URL('https://example.com/b'));
      const fromLink = plainToInstance(URL, link);
      const fromDateTime = plainToInstance(Moment, '2026-12-16T10:00:00Z');
      const fromDate = plainToInstance(Moment, new Date(0));

      expect(fromString).toBeInstanceOf(Link);
      expect((fromString as Link).href).toBe('https://example.com/a');
      expect(fromURL).toBeInstanceOf(Link);
      expect((fromURL as Link).href).toBe('https://example.com/b');
      expect(fromDateTime).toBeInstanceOf(Moment);
      expect((fromDateTime as Moment).getTime()).toBe(Date.UTC(2026, 11, 16, 10));
      expect(fromDate).toBeInstanceOf(Moment);
      expect((fromDate as Moment).getTime()).toBe(0);
      // Date makes a date of an instance of a subclass of Date, and URL a URL of an instance of a subclass of URL.
      expect(Object.getPrototypeOf(fromLink)).toBe(URL.prototype);
      expect((fromLink as URL).href).toBe(link.href);
      expect(Object.getPrototypeOf(plainToInstance(Date, new Moment(0)))).toBe(Date.prototype);
    });

    it('converts each element of an array, and leaves the ones it cannot convert, as Date does', async () => {
      const url = new URL('https://example.com/b');

      const urls = plainToInstance(URL, ['https://example.com/a', '/a', 5, null, undefined, url]);
      const dates = plainToInstance(Date, ['2026-12-16T10:00:00Z', '/a', null]);

      expect(urls).toEqual([new URL('https://example.com/a'), '/a', 5, null, undefined, url]);
      expect(urls[5]).not.toBe(url);
      expect(plainToInstance(Link, ['https://example.com/a'])[0]).toBeInstanceOf(Link);
      // toStrictEqual compares the classes of the dates too.
      expect(plainToInstance(Moment, ['2026-12-16T10:00:00Z', '2026-12-16'])).toStrictEqual([
        new Moment(Date.UTC(2026, 11, 16, 10)),
        '2026-12-16',
      ]);
      expect(plainToInstance(Moment, [0])[0]).toBeInstanceOf(Moment);
      expect(dates).toEqual([new Date(Date.UTC(2026, 11, 16, 10)), '/a', null]);
      await expect(plainToInstanceAsync(URL, ['mailto:ada@example.com', null])).resolves.toEqual([
        new URL('mailto:ada@example.com'),
        null,
      ]);
    });

    it('converts the same way in the ClassTransformer method and in @TransformPlainToInstance', () => {
      class Site {
        @TransformPlainToInstance(URL)
        home(): unknown {
          return 'https://example.com/';
        }
      }

      expect(new ClassTransformer().plainToInstance(URL, 'https://example.com/')).toEqual(
        new URL('https://example.com/'),
      );
      expect(new Site().home()).toEqual(new URL('https://example.com/'));
    });
  });

  it('follows the same rule in the ClassTransformer method and in @TransformPlainToInstance', () => {
    class Users {
      @TransformPlainToInstance(User)
      find(): unknown {
        return 'Ana';
      }
    }

    expect(() => new ClassTransformer().plainToInstance(User, 'Ana' as unknown as object)).toThrow(TransformationError);
    expect(() => new Users().find()).toThrow(TransformationError);
  });

  it('is an object, an array, null or undefined in the types, but for the built-in classes', () => {
    const transformer = new ClassTransformer();
    const body: unknown = { name: 'Ana' };

    // @ts-expect-error A class whose instances are objects takes no string.
    expect(() => plainToInstance(User, 'Ana')).toThrow(TransformationError);
    // @ts-expect-error The method of ClassTransformer has the same types.
    expect(() => transformer.plainToInstance(User, 5)).toThrow(TransformationError);
    // @ts-expect-error A value of an unknown type is narrowed to an object first.
    expect(plainToInstance(User, body)).toEqual(user('Ana'));
    class Email {
      readonly address: string;

      constructor(address: string) {
        this.address = address;
      }
    }
    class Slug {
      readonly text: string;

      constructor(text: string) {
        this.text = text;
      }

      static canParse(text: string): boolean {
        return /^[a-z-]+$/.test(text);
      }
    }
    // @ts-expect-error A class whose constructor takes a string is no URL: it takes objects too.
    expect(() => plainToInstance(Email, 'ada@example.com')).toThrow(TransformationError);
    // @ts-expect-error So does one with a static canParse method, which URL has among others.
    expect(() => plainToInstance(Slug, 'a-slug')).toThrow(TransformationError);

    const one: User = plainToInstance(User, { name: 'Ana' });
    const many: User[] = plainToInstance(User, [{ name: 'Ana' }]);
    const fromMethod: User[] = transformer.plainToInstance(User, [{ name: 'Ana' }]);
    // A built-in class may leave a value it cannot convert as it is: its result is unknown.
    const date: unknown = plainToInstance(Date, '2026-12-16T10:00:00Z');
    const url: unknown = plainToInstance(URL, 'https://example.com/');
    const urls: unknown[] = transformer.plainToInstance(URL, ['https://example.com/']);
    const buffers: unknown[] = plainToInstance(Buffer, ['a', 'b']);
    // @ts-expect-error The result of a built-in class may not be an instance of it.
    const notDate: Date = plainToInstance(Date, 'not a date');
    // @ts-expect-error Nor the result of URL, or of a subclass of URL.
    const notURL: URL = plainToInstance(URL, 'not a url');
    expect([one, many, fromMethod, date, url, urls, buffers, notDate, notURL]).toHaveLength(9);
    expect(date).toBeInstanceOf(Date);
    expect(url).toBeInstanceOf(URL);
    expect(notDate).toBe('not a date');
    expect(notURL).toBe('not a url');
  });
});
