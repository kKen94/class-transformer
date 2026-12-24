import {
  type ClassConstructor,
  type ClassTransformOptions,
  defaultMetadataStorage,
  Exclude,
  Expose,
  instanceToInstance,
  instanceToInstanceAsync,
  plainToInstance,
  plainToInstanceAsync,
  snakeCaseNaming,
  Transform,
  TransformationType,
  type TransformFnParams,
  Type,
} from '../../src/index';

// A property that the plain object lacks, or holds as undefined, keeps what the class gives to its new instances.

type ToInstance = <T extends object>(
  cls: ClassConstructor<T>,
  plain: object,
  options?: ClassTransformOptions,
) => T | Promise<T>;

const toInstance: [string, ToInstance][] = [
  ['plainToInstance', plainToInstance],
  ['plainToInstanceAsync', plainToInstanceAsync],
];

// typestack/class-transformer#1429
describe.each(toInstance)('the initial value of a property, in %s', (_name, run) => {
  class User {
    @Expose({ name: 'AGE' })
    @Transform(({ value }) => parseInt(value as string, 10))
    age: number;

    @Expose({ name: 'AGE_WITH_DEFAULT' })
    @Transform(({ value }) => parseInt(value as string, 10))
    ageWithDefault?: number = 18;

    @Expose({ name: 'FIRST_NAME' })
    firstName: string;

    @Expose({ name: 'FIRST_NAME_WITH_DEFAULT' })
    firstNameWithDefault?: string = 'default first name';

    @Transform(({ value }) => !!value)
    admin: boolean;

    @Transform(({ value }) => !!value)
    adminWithDefault?: boolean = false;

    lastName: string;

    lastNameWithDefault?: string = 'default last name';
  }

  it('stays when the plain object lacks the property, with a decorator and without', async () => {
    const user = await run(User, {});

    expect(user).toBeInstanceOf(User);
    expect(user).toEqual({
      age: NaN,
      ageWithDefault: 18,
      firstName: undefined,
      firstNameWithDefault: 'default first name',
      adminWithDefault: false,
      lastNameWithDefault: 'default last name',
    });
  });

  // typestack/class-transformer#1330
  it('is the value that the @Transform functions receive', async () => {
    class Settings {
      @Expose()
      @Transform(({ value }) => [value])
      theme: string | string[] = 'light';

      @Expose()
      @Transform(({ value }) => [value])
      locale: string | string[];

      @Expose()
      @Type(() => Number)
      @Transform(({ value }) => (value as number) * 2)
      pageSize: number = 10;
    }

    expect(await run(Settings, {})).toEqual({ theme: ['light'], locale: [undefined], pageSize: 20 });
    expect(await run(Settings, { theme: 'dark', locale: 'it', pageSize: '5' })).toEqual({
      theme: ['dark'],
      locale: ['it'],
      pageSize: 10,
    });
  });

  it('is the object that the new instance holds, never a copy, nor one shared by two instances', async () => {
    class Theme {
      name = 'light';
    }
    const made: Theme[] = [];
    class Settings {
      @Expose()
      @Type(() => Theme)
      theme = made[made.push(new Theme()) - 1];

      @Expose()
      tags: string[] = [];
    }

    const [first, second] = [await run(Settings, {}), await run(Settings, { theme: undefined, tags: undefined })];

    expect(first.theme).toBe(made[0]);
    expect(second.theme).toBe(made[1]);
    expect(first.tags).not.toBe(second.tags);
  });

  it('is written only when a function changes it: no setter and no read-only property receives it', async () => {
    const received: unknown[] = [];
    class Account {
      declare id: number;
      #hash = 'none';

      constructor() {
        Object.defineProperty(this, 'id', { value: 7, enumerable: true });
      }

      @Expose()
      get hash(): string {
        return this.#hash;
      }

      set hash(value: string) {
        received.push(value);
        this.#hash = `hash of ${value}`;
      }

      @Expose()
      @Transform(({ value }) => (value as string | undefined) ?? 'written')
      set label(value: string) {
        received.push(value);
      }

      @Expose()
      set nick(value: string) {
        received.push(value);
      }

      @Expose()
      @Transform(({ value }) => value)
      get city(): string {
        return 'Rome';
      }

      set city(value: string) {
        received.push(value);
      }
    }
    Expose()(Account.prototype, 'id');

    const account = await run(Account, { hash: undefined });

    expect(account.hash).toBe('none');
    expect(account.id).toBe(7);
    expect(received).toEqual(['written']);
  });
});

// The getter of a default may need the values set before it, which an async transformation may wait for.
describe('the initial value that a getter computes, in plainToInstanceAsync', () => {
  const later = <T>(value: T): Promise<T> => new Promise(resolve => setTimeout(() => resolve(value), 5));
  const asText = ({ value }: TransformFnParams): string => `<${String(value)}>`;

  class User {
    @Transform(({ value }) => later(value))
    firstName: string;

    lastName: string;

    #shown: string | undefined;

    @Expose()
    @Transform(asText)
    get shown(): string {
      return this.#shown ?? `${this.firstName} ${this.lastName}`;
    }

    set shown(value: string) {
      this.#shown = value;
    }

    @Expose({ path: ['settings', 'nick'] })
    @Transform(asText)
    get nick(): string {
      return this.#nick ?? `${this.shown} (${this.firstName})`;
    }

    set nick(value: string) {
      this.#nick = value;
    }

    #nick: string | undefined;

    city: string;
  }

  it.each([
    ['promises', { firstName: later('Ada'), lastName: later('Lovelace'), city: later('London') }],
    ['the promises of functions', { firstName: 'Ada', lastName: 'Lovelace', city: 'London' }],
    ['a promise of undefined', { firstName: 'Ada', lastName: 'Lovelace', shown: later(undefined), city: 'London' }],
  ])('is read once the values before it are written, those of %s included', async (_name, plain) => {
    const user = await plainToInstanceAsync(User, plain);

    expect(user.shown).toBe('<Ada Lovelace>');
    expect(user.nick).toBe('<<Ada Lovelace> (Ada)>');
    expect(user.city).toBe('London');
  });

  it('gives way to a value that comes, which the values after it do not wait for', async () => {
    const plain = { firstName: 'Ada', shown: later('Countess'), settings: later({ nick: 'ada' }) };

    expect(await plainToInstanceAsync(User, plain)).toMatchObject({ shown: '<Countess>', nick: '<ada>' });
  });

  it('is not written when a function resolves to it as it is', async () => {
    const received: unknown[] = [];
    class Account {
      @Expose()
      @Transform(({ value }) => later(value))
      get city(): string {
        return 'Rome';
      }

      set city(value: string) {
        received.push(value);
      }
    }

    await plainToInstanceAsync(Account, {});

    expect(received).toEqual([]);
  });
});

// Every place that a property can have in a plain object, and every option that chooses the place, the property or its
// new value.
describe('the initial values with each option', () => {
  class Theme {
    name = 'light';
  }

  class Settings {
    plain: unknown = 1;

    @Transform(({ value }) => value)
    transformed: unknown = 2;

    @Expose()
    exposed: unknown = 3;

    @Expose({ name: 'page_size' })
    renamed: unknown = 4;

    @Expose({ path: ['display', 'zoom'] })
    atPath: unknown = 5;

    @Expose({ path: ['display', 'mode', 'dark'] })
    atDeepPath: unknown = 6;

    @Expose({ name: 'admin_level', groups: ['admin'] })
    @Expose({ name: 'level', groups: ['admin', 'user'] })
    inGroups: unknown = 7;

    @Expose({ name: 'read_from', toClassOnly: true })
    @Expose({ name: 'written_to', toPlainOnly: true })
    twoNames: unknown = 8;

    @Expose({ name: 'new_name', since: 2 })
    @Expose({ name: 'old_name', until: 2 })
    versioned: unknown = 9;

    @Expose()
    @Exclude({ if: ({ value }) => value === 'never' })
    conditional: unknown = 10;

    @Expose()
    @Type(() => Theme)
    theme: unknown = new Theme();

    @Expose()
    nothing: unknown = null;
  }

  const options: [string, ClassTransformOptions][] = [
    ['no option', {}],
    ['exposeUnsetFields: false', { exposeUnsetFields: false }],
    ['exposeNullFields: false', { exposeNullFields: false }],
    ['both of them false', { exposeUnsetFields: false, exposeNullFields: false }],
    [
      'createInstance',
      { createInstance: cls => Object.assign(new cls(), { exposed: 'given', renamed: [], plain: 0 }) },
    ],
    ["direction: 'output'", { direction: 'output' }],
    ['groups', { groups: ['user'] }],
    ['a version', { version: 1 }],
    ["strategy: 'excludeAll'", { strategy: 'excludeAll' }],
    ['excludeExtraneousValues', { excludeExtraneousValues: true }],
    ['the declared properties', { excludeExtraneousValues: true, strategy: 'exposeAll' }],
    ['namingPolicy', { namingPolicy: snakeCaseNaming }],
    ['ignoreDecorators', { ignoreDecorators: true }],
    ['enableImplicitConversion', { enableImplicitConversion: true }],
  ];
  const cases = options.flatMap(([name, given]) =>
    toInstance.map(([runName, run]): [string, string, ToInstance, ClassTransformOptions] => [
      runName,
      name,
      run,
      given,
    ]),
  );

  const properties = Object.keys(new Settings()) as (keyof Settings)[];

  /** The new instance that a transformation with the options fills. */
  function newSettings({ createInstance = cls => new cls() }: ClassTransformOptions): Settings {
    return createInstance(Settings, {}) as Settings;
  }

  /** The properties that have a place in the plain objects that a transformation with the options reads. */
  function placedProperties(given: ClassTransformOptions): (keyof Settings)[] {
    return properties.filter(property => findPath(property, given) !== undefined);
  }

  function findPath(property: string, given: ClassTransformOptions): readonly string[] | undefined {
    return defaultMetadataStorage.findPlainPlace(Settings, property, TransformationType.PLAIN_TO_CLASS, given)?.path;
  }

  /** The plain object that holds a value at the place of every property. */
  function plainWith(value: () => unknown, given: ClassTransformOptions): object {
    const plain: Record<string, unknown> = {};
    for (const property of properties) {
      const path = findPath(property, given) ?? [];
      let holder = plain;
      path.forEach((key, index) => {
        holder[key] ??= index === path.length - 1 ? value() : {};
        holder = holder[key] as Record<string, unknown>;
      });
    }
    return plain;
  }

  it.each(cases)(
    'stay when the plain object lacks them or holds undefined, in %s with %s',
    async (name, _, run, given) => {
      const plains = [{}, plainWith(() => undefined, given)];
      // In an async transformation the value of a promise counts.
      if (name === 'plainToInstanceAsync') plains.push(plainWith(() => Promise.resolve(undefined), given));

      for (const plain of plains) {
        const settings = await run(Settings, plain, given);

        expect(settings).toBeInstanceOf(Settings);
        expect(settings).toStrictEqual(newSettings(given));
      }
    },
  );

  it.each(cases)(
    'give way to a value, and to null unless it is left out, in %s with %s',
    async (_name, _, run, given) => {
      const placed = placedProperties(given);
      const withAll = (value: unknown): object =>
        Object.assign(newSettings(given), Object.fromEntries(placed.map(property => [property, value])));

      expect(placed.length).toBeGreaterThan(8);
      // A value that the conversions of no class change: Theme makes an instance of an object only.
      expect(
        await run(
          Settings,
          plainWith(() => 'x', given),
          given,
        ),
      ).toStrictEqual(withAll('x'));
      expect(
        await run(
          Settings,
          plainWith(() => null, given),
          given,
        ),
      ).toStrictEqual(given.exposeNullFields === false ? newSettings(given) : withAll(null));
    },
  );
});

describe.each(toInstance)('a property without an initial value that the plain object lacks, in %s', (_name, run) => {
  class Search {
    @Expose()
    text: unknown;

    @Expose({ path: ['page', 'size'] })
    size: unknown;
  }
  // The fields of a new instance hold undefined: Object.create makes one without them.
  const createInstance = (cls: ClassConstructor<object>): object => Object.create(cls.prototype as object) as object;

  it('is set to undefined, or left out with exposeUnsetFields: false', async () => {
    for (const plain of [{}, { text: undefined, page: { size: undefined } }]) {
      expect(await run(Search, plain)).toStrictEqual(new Search());
      expect(Object.keys(await run(Search, plain, { createInstance }))).toEqual(['text', 'size']);
      expect(Object.keys(await run(Search, plain, { exposeUnsetFields: false }))).toEqual([]);
      expect(Object.keys(await run(Search, plain, { createInstance, exposeUnsetFields: false }))).toEqual([]);
    }
  });
});

describe.each(toInstance)('a property whose path is missing, in %s', (_name, run) => {
  it('goes through its functions as one whose name is missing does', async () => {
    const received: [string, unknown][] = [];
    const note = ({ key, value }: TransformFnParams): unknown => {
      received.push([key, value]);
      return value ?? 'none';
    };
    class Order {
      @Expose({ name: 'customer_id' })
      @Transform(note)
      customerId: unknown;

      @Expose({ path: ['customer', 'name'] })
      @Transform(note)
      customerName: unknown;

      @Expose({ path: ['customer', 'city'] })
      @Transform(note)
      city: unknown = 'Dushanbe';
    }

    for (const plain of [{}, { customer: null }, { customer: 'Ada' }, { customer: {} }]) {
      received.length = 0;

      expect(await run(Order, plain)).toEqual({ customerId: 'none', customerName: 'none', city: 'Dushanbe' });
      expect(received).toEqual([
        ['customerId', undefined],
        ['customerName', undefined],
        ['city', 'Dushanbe'],
      ]);
    }
  });
});

describe.each(toInstance)('undefined in the data that no class gives initial values to, in %s', (_name, run) => {
  it('stays, whatever the new object inherits under its key', async () => {
    class Holder {
      data: unknown;
    }
    const data = { toString: undefined, size: undefined };

    expect((await run(Holder, { data })).data).toStrictEqual(data);
    expect(await run(Map, data)).toEqual(new Map(Object.entries(data)));
  });
});

describe('the initial values and instanceToInstance', () => {
  class Draft {
    @Expose()
    status: string | undefined = 'new';
  }
  const published = Object.assign(new Draft(), { status: undefined });

  it('do not take the place of undefined, which the instance holds', async () => {
    expect(instanceToInstance(published)).toStrictEqual(published);
    expect(await instanceToInstanceAsync(published)).toStrictEqual(published);
  });
});
