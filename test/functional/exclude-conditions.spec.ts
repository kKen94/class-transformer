import {
  type AsyncTransformOptions,
  type ClassTransformOptions,
  defaultMetadataStorage,
  Exclude,
  type ExcludeOptions,
  Expose,
  instanceToInstance,
  instanceToInstanceAsync,
  instanceToPlain,
  instanceToPlainAsync,
  plainToInstance,
  plainToInstanceAsync,
  snakeCaseNaming,
  Transform,
  TransformationType,
  type TransformFnParams,
  Type,
} from '../../src/index';

// The condition of @Exclude({ if }) decides for each object, where groups and versions decide for the whole
// transformation.

/** Makes an instance with the properties given, which its class declares without values. */
function make<T extends object>(cls: new () => T, properties: object = {}): T {
  return Object.assign(new cls(), properties);
}

/** Transforms an object with the properties given: into an instance, or out of one, or both. */
type Run = (cls: new () => object, properties: object, options?: AsyncTransformOptions) => unknown;

const { PLAIN_TO_CLASS, CLASS_TO_PLAIN, CLASS_TO_CLASS } = TransformationType;
const toPlain: [string, Run, TransformationType][] = [
  ['instanceToPlain', (cls, value, options) => instanceToPlain(make(cls, value), options), CLASS_TO_PLAIN],
  ['instanceToPlainAsync', (cls, value, options) => instanceToPlainAsync(make(cls, value), options), CLASS_TO_PLAIN],
];
const toInstance: [string, Run, TransformationType][] = [
  ['plainToInstance', (cls, value, options) => plainToInstance(cls, value, options), PLAIN_TO_CLASS],
  ['plainToInstanceAsync', (cls, value, options) => plainToInstanceAsync(cls, value, options), PLAIN_TO_CLASS],
  ['instanceToInstance', (cls, value, options) => instanceToInstance(make(cls, value), options), CLASS_TO_CLASS],
  [
    'instanceToInstanceAsync',
    (cls, value, options) => instanceToInstanceAsync(make(cls, value), options),
    CLASS_TO_CLASS,
  ],
];
const all = [...toPlain, ...toInstance];

/** Runs a sync or an async transformation, whose error rejects the promise. */
const attempt = (run: () => unknown): Promise<unknown> => Promise.resolve().then(run);

const isPrivate = ({ obj }: TransformFnParams): boolean => obj.isPrivate === true;
const never = (): boolean => false;

describe.each(all)('the condition of @Exclude, in %s', (name, run, type) => {
  const isAsync = name.endsWith('Async');

  // typestack/class-transformer#614
  it('leaves the property out of the objects for which it is true', async () => {
    class User {
      isPrivate: boolean;

      @Exclude({ if: isPrivate })
      phone: string;
    }
    class Team {
      @Type(() => User)
      users: User[];
    }
    const users = [
      { isPrivate: true, phone: '1' },
      { isPrivate: false, phone: '2' },
    ];

    const team = (await run(Team, { users: users.map(user => make(User, user)) })) as Team;

    expect(team.users.map(user => user.phone)).toEqual([undefined, '2']);
  });

  it('receives the value that the object holds, its property, the object, and what the transformation has', async () => {
    const asked: TransformFnParams[] = [];
    class User {
      @Expose({ name: 'phone_number' })
      @Transform(({ value }) => `+${String(value)}`)
      @Exclude({
        if: params => {
          asked.push(params);
          return false;
        },
      })
      phone: unknown;
    }
    const { signal } = new AbortController();
    const options = { context: {}, groups: ['admin'], signal };
    const key = type === PLAIN_TO_CLASS ? 'phone_number' : 'phone';

    const user = (await run(User, { [key]: '1' }, options)) as object;

    expect(Object.values(user)).toEqual(['+1']);
    expect(asked).toHaveLength(1);
    const [{ obj, ...params } = {}] = asked as Partial<TransformFnParams>[];
    expect(obj).toEqual({ [key]: '1' });
    expect(obj).toBeInstanceOf(type === PLAIN_TO_CLASS ? Object : User);
    expect(params).toEqual({
      value: '1',
      key: 'phone',
      type,
      options: expect.objectContaining(options) as unknown,
      context: options.context,
      signal: isAsync ? signal : undefined,
    });
    expect(params.context).toBe(options.context);
  });

  it('is asked once for each object that has the property or whose class exposes it, and for no other', async () => {
    const isHidden = jest.fn(({ value }: TransformFnParams) => value === 'b');
    class Tag {
      @Exclude({ if: isHidden })
      text: string;
    }
    class ExposedTag {
      @Expose()
      @Exclude({ if: isHidden })
      text: string;
    }
    const ask = async (cls: new () => object, ...tags: object[]): Promise<unknown[]> => {
      isHidden.mockClear();
      for (const tag of tags) await run(cls, tag);
      return isHidden.mock.calls.map(([{ value }]) => value);
    };

    // A field without a value is a property of the instances: a copy or a plain object of one asks about it.
    const missing = type === PLAIN_TO_CLASS ? [] : [undefined];
    expect(await ask(Tag, { text: 'a' }, { text: 'b' }, {})).toEqual(['a', 'b', ...missing]);
    expect(await ask(ExposedTag, { text: 'a' }, {})).toEqual(['a', undefined]);
  });

  it('is asked before the functions of @Transform and @Type, which a property that it leaves out never reaches', async () => {
    const transform = jest.fn(({ value }: TransformFnParams) => value);
    const typeOf = jest.fn(() => Date);
    class Post {
      @Exclude({ if: ({ value }) => value === 0 })
      @Transform(transform)
      @Type(typeOf)
      at: unknown;
    }

    expect((await run(Post, { at: 0 })) as Post).not.toHaveProperty('at', 0);
    expect(transform).not.toHaveBeenCalled();
    expect(typeOf).not.toHaveBeenCalled();
    await run(Post, { at: 1 });
    expect(transform).toHaveBeenCalledTimes(1);
    expect(typeOf).toHaveBeenCalledTimes(1);
  });

  it('is one of several, each @Exclude being enough, those of the ancestors included', async () => {
    const has =
      (flag: string) =>
      ({ obj }: TransformFnParams): boolean =>
        flag in obj;
    class Base {
      @Exclude({ if: has('a') })
      text: string;
    }
    class Child extends Base {}
    Exclude({ if: has('b') })(Child.prototype, 'text');
    Exclude({ if: has('c') })(Child.prototype, 'text');
    class Always extends Base {}
    Exclude()(Always.prototype, 'text');
    const textOf = async (cls: new () => object, flag: string): Promise<unknown> =>
      ((await run(cls, { text: 'x', [flag]: true })) as Base).text;

    expect(await textOf(Child, 'none')).toBe('x');
    for (const flag of ['a', 'b', 'c']) expect(await textOf(Child, flag)).toBeUndefined();
    expect(await textOf(Always, 'none')).toBeUndefined();
  });

  it('wins over @Expose when it is true, and leaves the property to the other decorators when it is not', async () => {
    @Exclude()
    class Account {
      @Expose()
      id: number;

      @Exclude({ if: isPrivate })
      @Expose()
      email: string;

      // A condition exposes nothing by itself.
      @Exclude({ if: never })
      note: string;
    }
    const value = { id: 1, email: 'ada@example.com', note: 'x' };

    expect(await run(Account, value)).toEqual({ id: 1, email: 'ada@example.com' });
    expect(await run(Account, { ...value, isPrivate: true })).toEqual({ id: 1 });
    expect(await run(Account, { ...value, isPrivate: true }, { strategy: 'exposeAll' })).toEqual({ id: 1 });
  });

  it('is asked only in the direction, the groups and the versions of its @Exclude', async () => {
    const isHidden = jest.fn(() => true);
    class Report {
      @Exclude({ if: isHidden, toClassOnly: type === CLASS_TO_PLAIN, toPlainOnly: type !== CLASS_TO_PLAIN })
      other = 'a';

      @Exclude({ if: isHidden, groups: ['guest'] })
      grouped = 'b';

      @Exclude({ if: isHidden, since: 2 })
      versioned = 'c';
    }
    const values = { other: 1, grouped: 2, versioned: 3 };

    expect(await run(Report, values, { version: 1, groups: ['admin'] })).toEqual(values);
    expect(isHidden).not.toHaveBeenCalled();
    await run(Report, values, { version: 2, groups: ['guest'] });
    expect(isHidden).toHaveBeenCalledTimes(2);
  });

  it('is not asked with ignoreDecorators', async () => {
    const isHidden = jest.fn(() => true);
    class User {
      @Exclude({ if: isHidden })
      phone: string;
    }

    expect(await run(User, { phone: '1' }, { ignoreDecorators: true })).toEqual({ phone: '1' });
    expect(isHidden).not.toHaveBeenCalled();
  });

  // typestack/class-transformer#203
  it('can ask for groups that must all be there', async () => {
    const unlessAll = (...required: string[]): ExcludeOptions => ({
      if: ({ options }) => !required.every(group => options.groups?.includes(group)),
    });
    class User {
      @Exclude(unlessAll('admin', 'audit'))
      log: string;
    }
    const logOf = async (options?: ClassTransformOptions): Promise<unknown> =>
      ((await run(User, { log: 'x' }, options)) as User).log;

    expect(await logOf()).toBeUndefined();
    expect(await logOf({ groups: ['admin'] })).toBeUndefined();
    expect(await logOf({ groups: ['admin', 'audit', 'other'] })).toBe('x');
  });

  it('must return a boolean: a promise is a TypeError that names the property, whatever it resolves to', async () => {
    class User {
      phone: string;
    }
    class Admin extends User {}
    // An async function is what a mistake gives: its promise would count as true for every object.
    Exclude({ if: (() => Promise.resolve(false)) as unknown as () => boolean })(User.prototype, 'phone');

    await expect(attempt(() => run(Admin, { phone: '1' }))).rejects.toThrow(
      new TypeError('The condition of @Exclude() on User.phone returned a promise: it must return a boolean.'),
    );
  });

  it('gives the caller the error that it throws', async () => {
    const error = new Error('No user in the context.');
    class User {
      @Exclude({
        if: () => {
          throw error;
        },
      })
      phone: string;
    }

    await expect(attempt(() => run(User, { phone: '1' }))).rejects.toBe(error);
  });

  it('takes a value that is no boolean as if (...) takes it', async () => {
    class User {
      @Exclude({ if: ({ obj }) => obj.flag as boolean })
      phone: string;
    }
    const phoneOf = async (flag: unknown): Promise<unknown> => ((await run(User, { phone: '1', flag })) as User).phone;

    for (const flag of [undefined, null, 0, '']) expect(await phoneOf(flag)).toBe('1');
    for (const flag of [1, 'yes', {}]) expect(await phoneOf(flag)).toBeUndefined();
  });

  it('works with the other options that choose the names', async () => {
    class User {
      firstName: string;

      @Exclude({ if: isPrivate })
      @Expose()
      phoneNumber: string;
    }
    const plain = { first_name: 'Ada', phone_number: '1' };
    const value = type === PLAIN_TO_CLASS ? plain : { firstName: 'Ada', phoneNumber: '1' };
    const result = type === CLASS_TO_PLAIN ? plain : { firstName: 'Ada', phoneNumber: '1' };
    const options = { namingPolicy: snakeCaseNaming, exposeUnsetFields: false };

    expect(await run(User, value, options)).toEqual(result);
    const left = (await run(User, { ...value, isPrivate: true }, options)) as object;
    expect(Object.values(left)).not.toContain('1');
  });
});

describe.each(toPlain)('a property that the condition of @Exclude leaves out, in %s', (_name, run) => {
  it('leaves no key and no object of its path in the plain object', async () => {
    class User {
      isPrivate: boolean;

      @Exclude({ if: isPrivate })
      phone = '1';

      @Expose({ path: ['contacts', 'email'] })
      @Exclude({ if: isPrivate })
      email = 'ada@example.com';

      @Expose()
      @Exclude({ if: isPrivate })
      label(): string {
        return 'Ada';
      }
    }

    expect(Object.keys((await run(User, { isPrivate: true })) as object)).toEqual(['isPrivate']);
    expect(await run(User, { isPrivate: false })).toEqual({
      isPrivate: false,
      phone: '1',
      label: 'Ada',
      contacts: { email: 'ada@example.com' },
    });
  });

  it('stays out when @Type names the class that has the condition, and the value is of a subclass', async () => {
    class Person {
      isPrivate: boolean;

      @Exclude({ if: isPrivate })
      phone: string;
    }
    class Employee extends Person {}
    Expose({ name: 'work_phone' })(Employee.prototype, 'phone');
    class Team {
      @Type(() => Person)
      people: Person[];
    }
    const people = [make(Employee, { isPrivate: true, phone: '1' }), make(Employee, { isPrivate: false, phone: '2' })];

    expect(await run(Team, { people })).toEqual({
      people: [{ isPrivate: true }, { isPrivate: false, work_phone: '2' }],
    });
  });

  it('may be a circular reference, which the condition is not asked about', async () => {
    const isHidden = jest.fn(never);
    class Node {
      @Exclude({ if: isHidden })
      self: unknown;
    }
    const node = new Node();
    node.self = node;

    expect(await run(class Holder {}, { node }, { enableCircularCheck: true })).toEqual({ node: {} });
    expect(isHidden).not.toHaveBeenCalled();
  });
});

describe.each(toInstance)('a property that the condition of @Exclude leaves out, in %s', (_name, run, type) => {
  it('keeps the initial value that the class gives it', async () => {
    const transform = jest.fn(({ value }: TransformFnParams) => value);
    class User {
      isPrivate: boolean;

      @Exclude({ if: isPrivate })
      @Transform(transform)
      role = 'user';
    }

    for (const role of ['admin', undefined]) {
      const user = await run(User, { isPrivate: true, role });

      expect(user).toBeInstanceOf(User);
      expect(user).toEqual({ isPrivate: true, role: 'user' });
    }
    expect(transform).not.toHaveBeenCalled();
  });

  it('is read from its path only when the condition is false', async () => {
    class User {
      isPrivate: boolean;

      @Expose({ path: ['contacts', 'email'] })
      @Exclude({ if: isPrivate })
      email: string;
    }
    // A copy keeps the names of the class.
    const contact = type === PLAIN_TO_CLASS ? { contacts: { email: 'a' } } : { email: 'a' };

    expect(((await run(User, { ...contact, isPrivate: false })) as User).email).toBe('a');
    expect(((await run(User, { ...contact, isPrivate: true })) as User).email).toBeUndefined();
  });
});

describe('the condition of @Exclude and promises', () => {
  let asked: unknown[];
  beforeEach(() => {
    asked = [];
  });

  class User {
    @Exclude({
      if: ({ value }) => {
        asked.push(value);
        return value === 'secret';
      },
    })
    phone: unknown;
  }

  it.each(all.filter(([name]) => name.endsWith('Async')))(
    'is asked once, about what the promise of the property resolves to, in %s',
    async (_name, run) => {
      expect(await run(User, { phone: Promise.resolve('secret') })).toEqual({});
      expect(await run(User, { phone: Promise.resolve('1') })).toEqual({ phone: '1' });
      expect(asked).toEqual(['secret', '1']);
    },
  );

  it.each(all.filter(([name]) => !name.endsWith('Async')))('is asked about the promise in %s', async (_name, run) => {
    const phone = Promise.resolve('secret');

    expect(await (run(User, { phone }) as User).phone).toBe('secret');
    expect(asked).toHaveLength(1);
    expect(asked[0]).toBe(phone);
  });
});

describe('the condition of @Exclude in the plain objects that instanceToPlain wrote', () => {
  it("is not asked with direction 'output': what is there went out", () => {
    const isHidden = jest.fn(() => true);
    class User {
      name: string;

      @Exclude({ if: isHidden })
      phone: string;
    }
    const received = { name: 'Ada', phone: '1' };

    expect(plainToInstance(User, received, { direction: 'output' })).toEqual(received);
    expect(isHidden).not.toHaveBeenCalled();
    expect(plainToInstance(User, received)).toEqual({ name: 'Ada' });
  });
});

describe('the condition of an @Exclude on a class', () => {
  it('is a TypeError when the decorator is applied', () => {
    const decorate = (): unknown => Exclude({ if: never })(class User {});

    expect(decorate).toThrow(new TypeError('@Exclude() on a class takes no if option: give it to properties.'));
  });
});

describe('PlainPlace.conditional', () => {
  class User {
    name: string;

    @Exclude({ if: never, toPlainOnly: true })
    phone: string;

    @Expose({ path: ['contacts', 'email'] })
    @Exclude({ if: never, groups: ['guest'] })
    email: string;

    @Exclude()
    @Exclude({ if: never })
    password: string;
  }
  class Admin extends User {}

  const isConditional = (
    property: string,
    type: TransformationType,
    options?: ClassTransformOptions,
  ): boolean | undefined => defaultMetadataStorage.findPlainPlace(Admin, property, type, options)?.conditional;

  it('tells the properties that a condition may leave out of some objects', () => {
    expect(isConditional('name', CLASS_TO_PLAIN)).toBe(false);
    expect(isConditional('phone', CLASS_TO_PLAIN)).toBe(true);
    expect(isConditional('email', CLASS_TO_PLAIN, { groups: ['guest'] })).toBe(true);
    expect(defaultMetadataStorage.findPlainPlace(Admin, 'phone', CLASS_TO_PLAIN)).toEqual({
      path: ['phone'],
      conditional: true,
      transformed: false,
    });
  });

  it('is false where the decorator of the condition does not apply', () => {
    expect(isConditional('phone', PLAIN_TO_CLASS)).toBe(false);
    expect(isConditional('email', CLASS_TO_PLAIN)).toBe(false);
    expect(isConditional('phone', CLASS_TO_PLAIN, { ignoreDecorators: true })).toBe(false);
  });

  it("follows the plain objects of instanceToPlain with direction 'output'", () => {
    expect(isConditional('phone', PLAIN_TO_CLASS, { direction: 'output' })).toBe(true);
  });

  it('is of no use to a property that is always left out, which has no place', () => {
    expect(defaultMetadataStorage.findPlainPlace(Admin, 'password', CLASS_TO_PLAIN)).toBeUndefined();
  });
});

it('a condition that is no function is refused when the decorator is applied', () => {
  const options = { if: true } as unknown as ExcludeOptions;

  expect(() => {
    Exclude(options)(class User {}.prototype, 'phone');
  }).toThrow(new TypeError('@Exclude() on phone takes a function as its if option.'));
});
