import {
  type ClassTransformOptions,
  Expose,
  instanceToInstance,
  instanceToInstanceAsync,
  instanceToPlain,
  instanceToPlainAsync,
  plainToInstance,
  plainToInstanceAsync,
  Transform,
  Type,
} from '../../src/index';

// With exposeNullFields: false, null is left out wherever exposeUnsetFields: false leaves undefined out.

/** Makes an instance with the properties given, which its class declares without values. */
function make<T extends object>(cls: new () => T, properties: object = {}): T {
  return Object.assign(new cls(), properties);
}

const without = { exposeNullFields: false };

/** Transforms an object with the properties given: into an instance, or out of one, or both. */
type Run = (cls: new () => object, properties: object, options?: ClassTransformOptions) => unknown;

const toPlain: [string, Run][] = [
  ['instanceToPlain', (cls, value, options) => instanceToPlain(make(cls, value), options)],
  ['instanceToPlainAsync', (cls, value, options) => instanceToPlainAsync(make(cls, value), options)],
];
const toInstance: [string, Run][] = [
  ['plainToInstance', (cls, value, options) => plainToInstance(cls, value, options)],
  ['plainToInstanceAsync', (cls, value, options) => plainToInstanceAsync(cls, value, options)],
  ['instanceToInstance', (cls, value, options) => instanceToInstance(make(cls, value), options)],
  ['instanceToInstanceAsync', (cls, value, options) => instanceToInstanceAsync(make(cls, value), options)],
];

describe.each([...toPlain, ...toInstance])('exposeNullFields, in %s', (name, run) => {
  class Holder {}

  // typestack/class-transformer#273, #284, #701, #721
  it('is true by default: null is a value like any other', async () => {
    const value = { a: null, data: { b: null } };

    expect(await run(Holder, value)).toEqual(value);
    expect(await run(Holder, value, { exposeNullFields: undefined })).toEqual(value);
  });

  it('leaves null out of the properties, of the nested data and of the entries of Maps, when it is false', async () => {
    const value = {
      a: null,
      b: 0,
      c: false,
      d: '',
      data: { a: null, deep: [{ a: null, b: 1 }] },
      map: new Map<string, unknown>([
        ['a', null],
        ['b', { a: null, c: 2 }],
      ]),
    };
    const { map, ...rest } = (await run(Holder, value, without)) as { map: object };

    expect(rest).toEqual({ b: 0, c: false, d: '', data: { deep: [{ b: 1 }] } });
    expect(map instanceof Map ? Object.fromEntries(map) : map).toStrictEqual({ b: { c: 2 } });
  });

  it('leaves alone undefined, which exposeUnsetFields is for, and the other way round', async () => {
    const value = { a: null, b: undefined };

    expect(Object.keys((await run(Holder, value, without)) as object)).toEqual(['b']);
    expect(Object.keys((await run(Holder, value, { exposeUnsetFields: false })) as object)).toEqual(['a']);
    expect(Object.keys((await run(Holder, value, { ...without, exposeUnsetFields: false })) as object)).toEqual([]);
  });

  it('keeps null in arrays and Sets, whose elements keep their place, and in records, whose values are data', async () => {
    class Report {
      list: unknown;
      set: unknown;

      @Type(() => Object, { collection: Object })
      record: unknown;
    }
    const value = {
      list: [null, 1, [null]],
      set: new Set([null, 1]),
      record: { a: null, b: undefined, c: { d: null } },
    };
    const options = { ...without, exposeUnsetFields: false };
    const { list, set, record } = (await run(Report, value, options)) as Report;

    expect(list).toEqual([null, 1, [null]]);
    expect([...(set as Set<unknown>)]).toEqual([null, 1]);
    // An object that a record holds is no record: its own keys are those of any data.
    expect(record).toStrictEqual({ a: null, b: undefined, c: {} });
  });

  it('is asked of what the @Transform functions return', async () => {
    class Post {
      @Transform(({ value }) => value ?? 'none')
      title: unknown;

      @Transform(() => null)
      text: unknown;
    }

    const post = (await run(Post, { title: null, text: 'a' }, { ...without, exposeUnsetFields: false })) as Post;

    expect(Object.entries(post)).toEqual([['title', 'none']]);
  });

  it('is decided once a promise has resolved, in the async functions', async () => {
    const value = { a: Promise.resolve(null), b: Promise.resolve(1), data: { c: Promise.resolve(null) } };
    // The sync functions keep the promises, which are values.
    const isAsync = name.endsWith('Async');

    const result = (await run(Holder, value, without)) as { a: unknown; data: object };

    expect(Object.keys(result)).toEqual(isAsync ? ['b', 'data'] : ['a', 'b', 'data']);
    expect(Object.keys(result.data)).toEqual(isAsync ? [] : ['c']);
    expect(await result.a).toBe(isAsync ? undefined : null);
  });
});

describe('exposeNullFields: false and the paths of @Expose', () => {
  class User {
    id: unknown;

    @Expose({ path: ['contacts', 'email'] })
    email: unknown;

    @Expose({ path: ['contacts', 'phone', 'home'] })
    phone: unknown;
  }

  it.each(toPlain)('leaves out the objects on the way to a null, in %s', async (_name, run) => {
    expect(await run(User, { id: 1, email: null, phone: null }, without)).toStrictEqual({ id: 1 });
    expect(await run(User, { id: 1, email: null, phone: '2' }, without)).toStrictEqual({
      id: 1,
      contacts: { phone: { home: '2' } },
    });
  });

  it('does so once a promise has resolved to null, in instanceToPlainAsync', async () => {
    const user = make(User, { id: 1, email: Promise.resolve(null), phone: Promise.resolve(null) });

    expect(await instanceToPlainAsync(user, without)).toStrictEqual({ id: 1 });
  });
});

describe.each(toInstance)('exposeNullFields: false and the initial values, in %s', (name, run) => {
  class User {
    name: unknown;
    role: unknown = 'user';

    @Expose({ path: ['settings', 'theme'] })
    theme: unknown = 'light';
  }

  // typestack/class-transformer#701
  it('keeps the value that the class gives to a property', async () => {
    const value = { name: null, role: null, theme: null, settings: { theme: null } };
    const nulls = (await run(User, value)) as User;
    const user = (await run(User, value, without)) as User;

    expect([nulls.name, nulls.role, nulls.theme]).toEqual([null, null, null]);
    expect([user.name, user.role, user.theme]).toEqual([undefined, 'user', 'light']);
    expect(Object.keys(user)).toContain('name');
  });

  it('keeps it when a promise resolves to null, in the async functions', async () => {
    const user = (await run(User, { role: Promise.resolve(null) }, without)) as User;

    // The sync functions keep the promise, which is a value.
    expect(await user.role).toBe(name.endsWith('Async') ? 'user' : null);
  });

  it('leaves no field without a value together with exposeUnsetFields: false', async () => {
    const user = (await run(User, { name: null }, { ...without, exposeUnsetFields: false })) as User;

    expect(Object.keys(user)).toEqual(['role', 'theme']);
  });
});

describe('null given to a transformation', () => {
  it('comes back, whatever exposeNullFields says', async () => {
    class User {}

    expect(instanceToPlain(null, without)).toBeNull();
    expect(await instanceToPlainAsync(null, without)).toBeNull();
    expect(instanceToInstance(null, without)).toBeNull();
    expect(plainToInstance(User, null as object | null, without)).toBeNull();
    expect(await plainToInstanceAsync(User, [null] as unknown as object[], without)).toEqual([null]);
  });
});
