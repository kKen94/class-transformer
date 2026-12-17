import { ClassTransformer, plainToInstance, TransformPlainToInstance, Type } from '../../src/index';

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
  ])('throws a TypeError on %s', (_name, value) => {
    expect(() => plainToInstance(User, value as object)).toThrow(TypeError);
  });

  it('throws an error that names the class and the type of the value, never the value', () => {
    expect(() => plainToInstance(User, 'secret' as unknown as object)).toThrow(
      new TypeError(
        'plainToInstance cannot make an instance of User from a string: give it an object, an array of objects, null ' +
          'or undefined.',
      ),
    );
  });

  it('throws an error that names an anonymous class as a class', () => {
    const anonymous = (() => class {})();

    expect(() => plainToInstance(anonymous, 5 as unknown as object)).toThrow(
      'plainToInstance cannot make an instance of a class from a number',
    );
  });

  it('throws on an array that holds a value that is not an object', () => {
    expect(() => plainToInstance(User, [{ name: 'Ana' }, 'Bob'])).toThrow(TypeError);
    expect(() => plainToInstance(User, [[{ name: 'Ana' }], [1]])).toThrow(TypeError);
  });

  it('returns null and undefined as they are, also in an array', () => {
    expect(plainToInstance(User, null)).toBeNull();
    expect(plainToInstance(User, undefined)).toBeUndefined();
    expect(plainToInstance(User, [null, undefined, { name: 'Ana' }])).toEqual([null, undefined, user('Ana')]);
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

  it('makes a URL, or an instance of a subclass of URL, of a URL only: no object holds what its constructor needs', () => {
    class Link extends URL {}
    const link = new URL('https://example.com/a');

    for (const cls of [URL, Link]) {
      const copy = plainToInstance(cls, link);

      expect(copy).toBeInstanceOf(cls);
      expect(copy).not.toBe(link);
      expect(copy.href).toBe(link.href);
      expect(plainToInstance(cls, [new Link(link.href), null])).toEqual([new cls(link.href), null]);
      expect(plainToInstance(cls, undefined)).toBeUndefined();
      for (const value of [{ href: link.href }, new Date(0), new Map(), user('Ana'), [link, { href: link.href }]]) {
        expect(() => plainToInstance(cls, value)).toThrow(
          new TypeError(
            `plainToInstance cannot make an instance of ${cls.name} from an object: give it a URL, an array of URLs, ` +
              'null or undefined.',
          ),
        );
      }
      expect(() => plainToInstance(cls, link.href as unknown as object)).toThrow(
        `plainToInstance cannot make an instance of ${cls.name} from a string: give it a URL, an array of URLs`,
      );
    }
  });

  it('is converted into String, Number, Boolean, Date and Buffer', () => {
    expect(plainToInstance(String, 5)).toBe('5');
    expect(plainToInstance(Number, '5')).toBe(5);
    expect(plainToInstance(Boolean, 1)).toBe(true);
    expect(plainToInstance(Date, 0)).toEqual(new Date(0));
    expect(plainToInstance(Buffer, 'abc')).toEqual(Buffer.from('abc'));
    expect(plainToInstance(Number, ['1', '2'])).toEqual([1, 2]);
  });

  it('follows the same rule in the ClassTransformer method and in @TransformPlainToInstance', () => {
    class Users {
      @TransformPlainToInstance(User)
      find(): unknown {
        return 'Ana';
      }
    }

    expect(() => new ClassTransformer().plainToInstance(User, 'Ana' as unknown as object)).toThrow(TypeError);
    expect(() => new Users().find()).toThrow(TypeError);
  });

  it('is an object, an array, null or undefined in the types, but for the built-in classes', () => {
    const transformer = new ClassTransformer();
    const body: unknown = { name: 'Ana' };

    // @ts-expect-error A class whose instances are objects takes no string.
    expect(() => plainToInstance(User, 'Ana')).toThrow(TypeError);
    // @ts-expect-error The method of ClassTransformer has the same types.
    expect(() => transformer.plainToInstance(User, 5)).toThrow(TypeError);
    // @ts-expect-error A value of an unknown type is narrowed to an object first.
    expect(plainToInstance(User, body)).toEqual(user('Ana'));

    const one: User = plainToInstance(User, { name: 'Ana' });
    const many: User[] = plainToInstance(User, [{ name: 'Ana' }]);
    const fromMethod: User[] = transformer.plainToInstance(User, [{ name: 'Ana' }]);
    // A built-in class may leave a value it cannot convert as it is: its result is unknown.
    const date: unknown = plainToInstance(Date, '2026-12-16T10:00:00Z');
    const buffers: unknown[] = plainToInstance(Buffer, ['a', 'b']);
    // @ts-expect-error The result of a built-in class may not be an instance of it.
    const notDate: Date = plainToInstance(Date, 'not a date');
    expect([one, many, fromMethod, date, buffers, notDate]).toHaveLength(6);
    expect(date).toBeInstanceOf(Date);
    expect(notDate).toBe('not a date');
  });
});
