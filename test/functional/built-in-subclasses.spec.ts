import {
  type ClassConstructor,
  type ClassTransformOptions,
  Exclude,
  Expose,
  instanceToInstance,
  instanceToInstanceAsync,
  instanceToPlain,
  instanceToPlainAsync,
  MaxDepthExceededError,
  plainToInstance,
  plainToInstanceAsync,
  snakeCaseNaming,
  Transform,
  type TransformFnParams,
  Type,
  type TypeHelpOptions,
} from '../../src/index';

/** A promise of a value after some milliseconds. */
function after<T>(milliseconds: number, value: T): Promise<T> {
  return new Promise(resolve => setTimeout(() => resolve(value), milliseconds));
}

/** Makes a string upper case: the @Transform of the label of each subclass below. */
function upperCase({ value }: TransformFnParams): unknown {
  return typeof value === 'string' ? value.toUpperCase() : value;
}

class Owner {
  name: string;
}

// Subclasses of the built-in classes with the same decorated fields: one in a group, one from a version on, one
// excluded, which keeps its initializer, one transformed, and one that holds an instance.
class Page extends Array<unknown> {
  @Expose({ groups: ['admin'] })
  total: unknown;

  @Expose({ since: 2 })
  revision: unknown;

  @Exclude()
  secret: unknown = 'unset';

  @Transform(upperCase, { toClassOnly: true })
  label: unknown;

  @Type(() => Owner)
  owner: unknown;
}

class Tags extends Set<unknown> {
  @Expose({ groups: ['admin'] })
  total: unknown;

  @Expose({ since: 2 })
  revision: unknown;

  @Exclude()
  secret: unknown = 'unset';

  @Transform(upperCase, { toClassOnly: true })
  label: unknown;

  @Type(() => Owner)
  owner: unknown;
}

class Ledger extends Map<string, unknown> {
  @Expose({ groups: ['admin'] })
  total: unknown;

  @Expose({ since: 2 })
  revision: unknown;

  @Exclude()
  secret: unknown = 'unset';

  @Transform(upperCase, { toClassOnly: true })
  label: unknown;

  @Type(() => Owner)
  owner: unknown;
}

class Moment extends Date {
  @Expose({ groups: ['admin'] })
  total: unknown;

  @Expose({ since: 2 })
  revision: unknown;

  @Exclude()
  secret: unknown = 'unset';

  @Transform(upperCase, { toClassOnly: true })
  label: unknown;

  @Type(() => Owner)
  owner: unknown;
}

class Link extends URL {
  @Expose({ groups: ['admin'] })
  total: unknown;

  @Expose({ since: 2 })
  revision: unknown;

  @Exclude()
  secret: unknown = 'unset';

  @Transform(upperCase, { toClassOnly: true })
  label: unknown;

  @Type(() => Owner)
  owner: unknown;
}

/** The decorated fields of the subclasses. */
interface Fields {
  total: unknown;
  revision: unknown;
  secret: unknown;
  label: unknown;
  owner: unknown;
}

/** The values of the fields of the instances that the tests copy. */
const fields = { total: 2, revision: 3, secret: 'hidden', label: 'first', owner: { name: 'Ada' } };

/** A holder of a value without @Type, which plainToInstance transforms. */
class Holder {
  @Expose()
  value: unknown;
}

/** The time of the dates below. */
const time = Date.UTC(2026, 11, 16, 10);

/** A subclass: its name, a new instance of it, and what the instance holds besides its properties. */
type Subclass = [name: string, make: () => Fields & object, contents: (value: object) => unknown];

const collections: Subclass[] = [
  ['an array', () => Object.assign(new Page(), ['a', 1]), value => [...(value as Page)]],
  ['a Set', () => new Tags(['a', 1]), value => [...(value as Tags)]],
  ['a Map', () => new Ledger([['a', 1]]), value => [...(value as Ledger)]],
];
const datesAndURLs: Subclass[] = [
  ['a date', () => new Moment(time), value => (value as Date).getTime()],
  ['a URL', () => new Link('https://example.com/a?b=c'), value => (value as URL).href],
];

type Copy = (value: object, options?: ClassTransformOptions) => unknown;

/** The transformations that keep the classes of instances, which copy a value into its own class. */
const copies: [string, Copy][] = [
  ['instanceToInstance', (value, options) => instanceToInstance(value, options)],
  ['instanceToInstanceAsync', (value, options) => instanceToInstanceAsync(value, options)],
];
const plainCopies: [string, Copy][] = [
  ['plainToInstance', (value, options) => plainToInstance(Holder, { value }, options).value],
  ['plainToInstanceAsync', async (value, options) => (await plainToInstanceAsync(Holder, { value }, options)).value],
];

type Case = [name: string, transformation: string, make: Subclass[1], contents: Subclass[2], copy: Copy];

/** Each subclass in each transformation. */
function combine(subclasses: Subclass[], transformations: [string, Copy][]): Case[] {
  return subclasses.flatMap(([name, make, contents]) =>
    transformations.map(([transformation, copy]): Case => [name, transformation, make, contents, copy]),
  );
}

// instanceToInstance copies the subclasses of all five classes into themselves, and plainToInstance the dates and URLs
// that no @Type converts: it fills the collections that a class or @Type names, from their elements or entries only.
const cases = [...combine([...collections, ...datesAndURLs], copies), ...combine(datesAndURLs, plainCopies)];

describe('the copy of an instance of a subclass of Array, Set, Map, Date or URL', () => {
  it.each(cases)(
    'of %s keeps its class and gets its own properties, transformed with its decorators, in %s',
    async (_name, _transformation, make, contents, copy) => {
      const value = Object.assign(make(), fields);

      const result = (await copy(value)) as Fields & object;
      const admin = (await copy(value, { groups: ['admin'] })) as Fields;
      const first = (await copy(value, { version: 1 })) as Fields;

      expect(Object.getPrototypeOf(result)).toBe(Object.getPrototypeOf(value));
      expect(result).not.toBe(value);
      expect(contents(result)).toEqual(contents(value));
      expect(result.total).toBeUndefined();
      expect(admin.total).toBe(2);
      expect(result.revision).toBe(3);
      expect(first.revision).toBeUndefined();
      // An excluded property keeps what the constructor of the copy gives it.
      expect(result.secret).toBe('unset');
      expect(result.label).toBe('FIRST');
      expect(result.owner).toBeInstanceOf(Owner);
      expect(result.owner).toEqual({ name: 'Ada' });
      expect(result.owner).not.toBe(value.owner);
    },
  );

  it.each(combine(collections, copies))(
    'of %s gets only the exposed properties with the excludeAll strategy or excludeExtraneousValues, in %s',
    async (_name, _transformation, make, contents, copy) => {
      const value = Object.assign(make(), fields, { extra: 'x' });

      const all = (await copy(value)) as { extra?: unknown };
      const exposed = (await copy(value, { groups: ['admin'], strategy: 'excludeAll' })) as Fields & object;
      const declared = (await copy(value, { groups: ['admin'], excludeExtraneousValues: true })) as Fields & object;

      expect(all.extra).toBe('x');
      for (const result of [exposed, declared]) {
        expect(contents(result)).toEqual(contents(value));
        expect(result).toMatchObject({ total: 2, revision: 3, secret: 'unset' });
        expect(result.label).toBeUndefined();
        expect(result.owner).toBeUndefined();
        expect(Object.hasOwn(result, 'extra')).toBe(false);
      }
    },
  );

  it.each(combine(datesAndURLs, [...copies, ...plainCopies]))(
    'of %s gets the properties that its decorators keep, whatever the options choose or name, in %s',
    async (_name, _transformation, make, contents, copy) => {
      const value = Object.assign(make(), fields, { timeZone: 'Europe/Rome' });

      const allOptions: ClassTransformOptions[] = [
        { strategy: 'excludeAll' },
        { excludeExtraneousValues: true },
        { excludePrefixes: ['lab', 'time'] },
        { namingPolicy: snakeCaseNaming },
      ];
      for (const options of allOptions) {
        const result = (await copy(value, options)) as Fields & { timeZone?: unknown };

        // They are part of what the date or the URL is, as its time value or its href.
        expect(contents(result)).toEqual(contents(value));
        expect(result).toMatchObject({ revision: 3, secret: 'unset', label: 'FIRST', timeZone: 'Europe/Rome' });
        expect(result.total).toBeUndefined();
        expect(result.owner).toBeInstanceOf(Owner);
        expect(Object.hasOwn(result, 'time_zone')).toBe(false);
      }
      // Without the decorators that leave some out, it gets them all.
      expect(await copy(value, { ignoreDecorators: true })).toMatchObject({ total: 2, secret: 'hidden' });
    },
  );

  it.each([...copies, ...plainCopies])(
    'of a date or a URL takes its properties by their names in the class, never by those of plain objects, in %s',
    async (_transformation, copy) => {
      class Local extends Date {
        @Expose({ name: 'tz' })
        zone: unknown;

        @Expose({ path: ['place', 'city'] })
        city: unknown;
      }

      class Site extends URL {
        @Expose({ name: 'tz' })
        zone: unknown;

        @Expose({ path: ['place', 'city'] })
        city: unknown;
      }
      const properties = { zone: 'Europe/Rome', city: 'Rome', tz: 'data', place: 'data' };

      for (const value of [new Local(time), new Site('https://example.com/a')]) {
        const result = await copy(Object.assign(value, properties));

        expect(result).toBeInstanceOf(value.constructor);
        expect(result).toMatchObject(properties);
      }
    },
  );

  it.each(cases)(
    'of %s takes a function that a property holds as it is, never calling it, in %s',
    async (_name, _transformation, make, _contents, copy) => {
      const compare = jest.fn();
      const value = Object.assign(make(), { compare });

      const result = (await copy(value)) as { compare?: unknown };

      expect(result.compare).toBe(compare);
      expect(compare).not.toHaveBeenCalled();
    },
  );

  it.each(cases)(
    'of %s gets the properties that hold undefined only with exposeUnsetFields, in %s',
    async (_name, _transformation, make, _contents, copy) => {
      const value = Object.assign(make(), { extra: undefined });

      expect(Object.hasOwn((await copy(value)) as object, 'extra')).toBe(true);
      expect(Object.hasOwn((await copy(value, { exposeUnsetFields: false })) as object, 'extra')).toBe(false);
    },
  );

  it.each(cases)(
    'of %s leaves the methods of its class as they are, whatever its own properties are named, in %s',
    async (_name, _transformation, make, _contents, copy) => {
      const value = Object.assign(make(), { toString: 'text', label: 'first' });

      const result = (await copy(value)) as Fields & object;

      expect(Object.hasOwn(result, 'toString')).toBe(false);
      expect(typeof result.toString).toBe('function');
      expect(result.label).toBe('FIRST');
    },
  );

  it.each(cases)(
    'of %s treats a property that refers to the value as any circular reference, in %s',
    async (_name, transformation, make, _contents, copy) => {
      const value = make();
      Object.assign(value, { self: value });

      const result = (await copy(value, { enableCircularCheck: true })) as { self?: unknown };

      // With the circular check, instanceToInstance keeps the reference to the original, and plainToInstance leaves it
      // out; without it, the reference makes the transformation go past the maxDepth option.
      const keeps = transformation.startsWith('instanceToInstance');
      expect(Object.hasOwn(result, 'self')).toBe(keeps);
      expect(result.self).toBe(keeps ? value : undefined);
      await expect(Promise.resolve().then(() => copy(value))).rejects.toThrow(MaxDepthExceededError);
    },
  );

  it.each(cases.filter(([, transformation]) => transformation.endsWith('Async')))(
    'of %s waits for the promises that its properties hold, in %s',
    async (_name, _transformation, make, contents, copy) => {
      const value = Object.assign(make(), {
        total: after(10, 2),
        label: after(5, 'first'),
        owner: Promise.resolve({ name: 'Ada' }),
      });

      const result = (await copy(value, { groups: ['admin'] })) as Fields & object;

      expect(Object.getPrototypeOf(result)).toBe(Object.getPrototypeOf(value));
      expect(contents(result)).toEqual(contents(value));
      expect(result.total).toBe(2);
      expect(result.label).toBe('FIRST');
      expect(result.owner).toBeInstanceOf(Owner);
    },
  );

  it('is what instanceToPlain gave before, without the properties', async () => {
    const values = {
      page: Object.assign(new Page(), ['a', 1], fields),
      tags: Object.assign(new Tags(['a', 1]), fields),
      ledger: Object.assign(new Ledger([['a', 1]]), fields),
      moment: Object.assign(new Moment(time), fields),
      link: Object.assign(new Link('https://example.com/a'), fields),
    };

    for (const plain of [instanceToPlain(values), await instanceToPlainAsync(values)]) {
      // Arrays and Sets become arrays, Maps plain objects, dates and URLs instances of Date and URL themselves.
      expect(plain.page).toStrictEqual(['a', 1]);
      expect(plain.tags).toStrictEqual(['a', 1]);
      expect(plain.ledger).toStrictEqual({ a: 1 });
      expect(Object.getPrototypeOf(plain.moment)).toBe(Date.prototype);
      expect((plain.moment as Date).getTime()).toBe(time);
      expect(Object.getPrototypeOf(plain.link)).toBe(URL.prototype);
      expect((plain.link as URL).href).toBe('https://example.com/a');
      expect(Object.keys(plain.moment as object)).toEqual([]);
      expect(Object.keys(plain.link as object)).toEqual([]);
    }
  });
});

describe('the copy of an instance of a subclass of Array, Set or Map in instanceToInstance', () => {
  it.each(collections)(
    'of %s is made first, then gets its elements or entries, then its properties',
    async (_name, make) => {
      const element = Object.assign(new Owner(), { name: 'element' });
      const owner = Object.assign(new Owner(), { name: 'owner' });
      const value = make();
      if (value instanceof Map) value.set('b', element);
      else if (value instanceof Set) value.add(element);
      else (value as Page).push(element);
      Object.assign(value, { owner });
      const named = new Map<unknown, string>([
        [value, 'value'],
        [element, 'element'],
        [owner, 'owner'],
      ]);

      for (const [, copy] of copies) {
        const sources: object[] = [];
        const createInstance = (cls: ClassConstructor<object>, source: object): object => {
          sources.push(source);
          return new cls();
        };

        await copy(value, { createInstance });

        expect(sources.map(source => named.get(source))).toEqual(['value', 'element', 'owner']);
      }
    },
  );

  describe('whose property has a type function', () => {
    /** The elements or entries of the copy, each time the type function of its owner reads them. */
    const seen: unknown[] = [];
    const typeOfOwner = ({ newObject }: TypeHelpOptions): ClassConstructor<Owner> => {
      seen.push([...(newObject as Iterable<unknown>)]);
      return Owner;
    };

    class Chapters extends Array<unknown> {
      @Type(typeOfOwner)
      owner: unknown;
    }

    class Labels extends Set<unknown> {
      @Type(typeOfOwner)
      owner: unknown;
    }

    class Entries extends Map<string, unknown> {
      @Type(typeOfOwner)
      owner: unknown;
    }

    it.each<[string, (second: unknown) => Iterable<unknown>, unknown[]]>([
      ['an array', second => Object.assign(new Chapters(), ['a', second]), ['a', 'b']],
      ['a Set', second => new Labels(['a', second]), ['a', 'b']],
      [
        'a Map',
        second =>
          new Entries([
            ['a', 'a'],
            ['b', second],
          ]),
        [
          ['a', 'a'],
          ['b', 'b'],
        ],
      ],
    ])(
      'finds the copy of %s holding its elements or entries, up to one that instanceToInstanceAsync waits for',
      async (_name, make, contents) => {
        seen.length = 0;
        const owner = { name: 'Ada' };

        const results = [
          instanceToInstance(Object.assign(make('b'), { owner })),
          await instanceToInstanceAsync(Object.assign(make('b'), { owner })),
          await instanceToInstanceAsync(Object.assign(make(after(10, 'b')), { owner })),
        ];

        // The properties are transformed at the call, as every value is: a Map then has the key of the entry it waits
        // for, and an array or a Set has the elements before the one they wait for.
        const [first] = contents;
        expect(seen).toEqual([contents, contents, Array.isArray(first) ? [first, ['b', undefined]] : [first]]);
        for (const result of results) {
          expect([...result]).toEqual(contents);
          expect(result.owner).toBeInstanceOf(Owner);
        }
      },
    );
  });

  it('waits for the promises of the elements or entries and of the properties, in instanceToInstanceAsync', async () => {
    const values = [
      Object.assign(new Page(), ['a', after(10, 'b')]),
      new Tags(['a', after(10, 'b')]),
      new Ledger([
        ['a', 'a'],
        ['b', after(10, 'b')],
      ]),
    ];

    for (const value of values) {
      Object.assign(value, { label: after(5, 'first') });
      const result = (await instanceToInstanceAsync(value)) as Fields & Iterable<unknown>;

      expect(result).toBeInstanceOf(value.constructor);
      expect([...result]).toEqual(
        value instanceof Map
          ? [
              ['a', 'a'],
              ['b', 'b'],
            ]
          : ['a', 'b'],
      );
      expect(result.label).toBe('FIRST');
    }
  });

  it.each<[string, (second: unknown) => Fields & Iterable<unknown>]>([
    ['an array', second => Object.assign(new Page(), ['a', second])],
    ['a Set', second => new Tags(['a', second])],
    [
      'a Map',
      second =>
        new Ledger([
          ['a', 'a'],
          ['b', second],
        ]),
    ],
  ])('of %s has the properties as they are at the call, in instanceToInstanceAsync', async (_name, make) => {
    const owner = { name: 'Ada' };
    const value = Object.assign(make(after(20, 'b')), { label: 'first', owner });

    const copy = instanceToInstanceAsync(value);
    Object.assign(value, { label: 'later', secret: 'later', extra: 'later' });
    owner.name = 'Grace';
    const result = (await copy) as Fields & Iterable<unknown> & { extra?: unknown };

    expect([...result]).toEqual(
      value instanceof Map
        ? [
            ['a', 'a'],
            ['b', 'b'],
          ]
        : ['a', 'b'],
    );
    expect(result.label).toBe('FIRST');
    expect(result.owner).toEqual({ name: 'Ada' });
    expect(result.extra).toBeUndefined();
  });

  it('leaves no rejection of a property unhandled while it waits for the elements or entries', async () => {
    const makers = [
      (): object => Object.assign(new Page(), [after(20, 'a')]),
      (): object => new Tags([after(20, 'a')]),
      (): object => new Ledger([['a', after(20, 'a')]]),
    ];

    for (const make of makers) {
      // Jest fails a test in which a rejection goes unhandled: each comes before the element resolves.
      const direct = Object.assign(make(), { label: Promise.reject(new Error('label')) });
      const nested = Object.assign(make(), { extra: { deep: Promise.reject(new Error('deep')) } });

      await expect(instanceToInstanceAsync(direct)).rejects.toThrow('label');
      await expect(instanceToInstanceAsync(nested)).rejects.toThrow('deep');
      await after(30, undefined);
    }
  });

  it('sets the properties after the elements or entries, once they have resolved in instanceToInstanceAsync', async () => {
    class Report extends Array<unknown> {
      #lengths: number[] = [];

      @Expose()
      get title(): string {
        return this.#lengths.join();
      }

      set title(_title: string) {
        this.#lengths.push(this.length);
      }
    }
    const report = Object.assign(new Report(), ['a', 'b']);
    const pending = Object.assign(new Report(), ['a', after(10, 'b')]);

    expect(instanceToInstance(report).title).toBe('2');
    expect((await instanceToInstanceAsync(report)).title).toBe('2');
    expect((await instanceToInstanceAsync(pending)).title).toBe('2');
  });

  it('waits for the elements or entries of an instance without other properties, in instanceToInstanceAsync', async () => {
    class Report extends Array<unknown> {}
    class Sizes extends Map<string, unknown> {}

    const report = await instanceToInstanceAsync(Object.assign(new Report(), ['a', after(10, 'b')]));
    const sizes = await instanceToInstanceAsync(new Sizes([['a', after(10, 1)]]));

    expect([...report]).toEqual(['a', 'b']);
    expect([...sizes]).toEqual([['a', 1]]);
  });

  it('never calls the clear() of a new Map or Set that is empty', () => {
    class Ledger extends Map<string, number> {
      override clear(): never {
        throw new Error('A ledger keeps its entries.');
      }
    }

    expect([...instanceToInstance(new Ledger([['vat', 2]]))]).toEqual([['vat', 2]]);
  });

  it('copies the element at an index that @Expose() names once, as an element', async () => {
    class Row extends Array<unknown> {
      @Expose()
      2: unknown;

      @Expose()
      title: unknown;
    }
    // The elements of a sparse array come one after the other in the copy.
    const row = new Row();
    row[2] = 'c';
    row.title = 'first';

    for (const copy of [instanceToInstance(row), await instanceToInstanceAsync(row)]) {
      expect([...copy]).toEqual(['c']);
      expect(copy.title).toBe('first');
    }
  });

  it('leaves the indices and the length of an array out of its properties: its elements are copied once', () => {
    const value = new Page();
    value[3] = 'd';
    Object.assign(value, { label: 'first' });

    for (const options of [{}, { ignoreDecorators: true }]) {
      const copy = instanceToInstance(value, options);

      expect([...copy]).toEqual(['d']);
      expect(copy).toHaveLength(1);
      expect(Object.keys(copy).filter(key => /^\d+$/.test(key))).toEqual(['0']);
    }
  });

  it('copies the other own properties of a dense or a sparse array, a key past the last index included', async () => {
    // 4294967295 is no index: the last index of an array is 4294967294.
    const properties = { label: 'first', 4294967295: 'past' };
    const dense = Object.assign(new Page(), ['a', 'b'], properties);
    // The hole ends past the number of keys: a copy that took the sparse array for a dense one would lose properties.
    const sparse = new Page();
    sparse[9] = 'c';
    Object.assign(sparse, properties);

    for (const [value, elements] of [
      [dense, ['a', 'b']],
      [sparse, ['c']],
    ] as const) {
      for (const copy of [instanceToInstance(value), await instanceToInstanceAsync(value)] as Page[]) {
        expect(copy).toBeInstanceOf(Page);
        expect([...copy]).toEqual(elements);
        expect(copy.label).toBe('FIRST');
        expect((copy as Page & Record<number, unknown>)[4294967295]).toBe('past');
        expect(copy).toHaveLength(elements.length);
      }
    }
  });

  describe('a subclass whose constructor needs arguments', () => {
    /** Fails without the currency that the constructors below need. */
    const checkCurrency = (currency: unknown): void => {
      if (typeof currency !== 'string') throw new TypeError('The collection needs a currency.');
    };

    class Lines extends Array<unknown> {
      readonly currency: string;
      note: unknown;

      constructor(currency: string) {
        super();
        checkCurrency(currency);
        this.currency = currency;
      }
    }

    class Bag extends Set<unknown> {
      readonly currency: string;
      note: unknown;

      constructor(currency: string) {
        super();
        checkCurrency(currency);
        this.currency = currency;
      }
    }

    class Book extends Map<string, unknown> {
      readonly currency: string;
      note: unknown;

      constructor(currency: string) {
        super();
        checkCurrency(currency);
        this.currency = currency;
      }
    }

    it.each<[string, () => Lines | Bag | Book, (value: object) => unknown]>([
      ['an array', () => Object.assign(new Lines('CHF'), ['a']), value => [...(value as Lines)]],
      ['a Set', () => new Bag('CHF').add('a'), value => [...(value as Bag)]],
      ['a Map', () => new Book('CHF').set('a', 1), value => [...(value as Book)]],
    ])(
      'gets the properties of %s once createInstance has made it, over what it gave them',
      async (_name, make, contents) => {
        const value = Object.assign(make(), { note: 'paid' });
        const created: string[] = [];
        const createInstance = (cls: ClassConstructor<object>): object => {
          created.push(cls.name);
          return new (cls as new (currency: string) => object)('EUR');
        };

        for (const copy of [
          instanceToInstance(value, { createInstance }),
          await instanceToInstanceAsync(value, { createInstance }),
        ]) {
          expect(copy).toBeInstanceOf(value.constructor);
          expect(contents(copy)).toEqual(contents(value));
          expect(copy).toMatchObject({ currency: 'CHF', note: 'paid' });
        }
        expect(created).toEqual([value.constructor.name, value.constructor.name]);
        expect(() => instanceToInstance(value)).toThrow(new TypeError('The collection needs a currency.'));
      },
    );
  });
});

describe('plainToInstance into a subclass of Array, Set or Map', () => {
  it('fills it with the elements or entries of the value only, and leaves the other properties out', async () => {
    class Shelf {
      @Type(() => String, { collection: Page })
      pages: Page;
    }
    const pages = Object.assign(new Page(), ['a'], fields);
    const tags = Object.assign(new Tags(['b']), fields);
    const ledger = Object.assign(new Ledger([['c', 1]]), fields);

    for (const [shelf, set, map] of [
      [plainToInstance(Shelf, { pages }).pages, plainToInstance(Tags, tags), plainToInstance(Ledger, ledger)],
      [
        (await plainToInstanceAsync(Shelf, { pages })).pages,
        await plainToInstanceAsync(Tags, tags),
        await plainToInstanceAsync(Ledger, ledger),
      ],
    ] as const) {
      expect(shelf).toBeInstanceOf(Page);
      expect([...shelf]).toEqual(['a']);
      expect(set).toBeInstanceOf(Tags);
      expect([...set]).toEqual(['b']);
      expect(map).toBeInstanceOf(Ledger);
      expect([...map]).toEqual([['c', 1]]);
      for (const result of [shelf, set, map]) {
        expect(result).toMatchObject({ total: undefined, label: undefined, owner: undefined, secret: 'unset' });
      }
    }
  });
});

describe('the copy of a date or a URL', () => {
  class Stamp extends Date {
    @Exclude()
    received: unknown;

    constructor(time: number) {
      super(time);
      this.received = time;
    }
  }

  class Address extends URL {
    @Exclude()
    received: unknown;

    constructor(href: string) {
      super(href);
      this.received = href;
    }
  }

  class Event {
    @Type(() => Moment)
    at: unknown;

    @Type(() => Date)
    day: unknown;

    @Type(() => URL)
    link: unknown;

    @Type(() => Stamp)
    stamp: unknown;
  }

  it('calls the constructor of a subclass with the time value or the href, never createInstance', async () => {
    const createInstance = jest.fn((cls: ClassConstructor<object>) => new cls());
    const stamp = Object.assign(new Stamp(time), { received: 'changed' });
    const address = Object.assign(new Address('https://example.com/a'), { received: 'changed' });

    for (const [value, received] of [
      [stamp, time],
      [address, 'https://example.com/a'],
    ] as const) {
      for (const copy of [
        instanceToInstance(value, { createInstance }),
        await instanceToInstanceAsync(value, { createInstance }),
        plainToInstance(Holder, { value }, { createInstance }).value,
        (await plainToInstanceAsync(Holder, { value }, { createInstance })).value,
      ]) {
        expect(copy).toBeInstanceOf(value.constructor);
        expect(copy).not.toBe(value);
        expect((copy as Stamp | Address).received).toBe(received);
      }
    }
    // Holder is the only class whose instances these transformations make with createInstance.
    expect(createInstance.mock.calls.map(([cls]) => cls)).toEqual([Holder, Holder, Holder, Holder]);
  });

  it.each<[string, unknown, number]>([
    ['an RFC 3339 date-time', '2026-12-16T10:00:00Z', time],
    ['a number of milliseconds', time, time],
    ['a number with a fraction, whose time value the constructor receives', 1.9, 1],
  ])('converts %s given to @Type(() => SubclassOfDate) into an instance of the subclass', async (_name, at, value) => {
    const instance = (): Event => Object.assign(new Event(), { at, stamp: at });

    for (const event of [
      plainToInstance(Event, { at, stamp: at }),
      await plainToInstanceAsync(Event, { at: Promise.resolve(at), stamp: at }),
      instanceToInstance(instance()),
      await instanceToInstanceAsync(instance()),
    ]) {
      expect(event.at).toBeInstanceOf(Moment);
      expect((event.at as Moment).getTime()).toBe(value);
      expect((event.at as Moment).secret).toBe('unset');
      expect(event.stamp).toBeInstanceOf(Stamp);
      expect((event.stamp as Stamp).received).toBe(value);
    }
    // instanceToPlain makes no instance of the subclass, which is no plain value.
    for (const plain of [instanceToPlain(instance()), await instanceToPlainAsync(instance())]) {
      expect(plain).toMatchObject({ at, stamp: at });
    }
  });

  it('is a Date or a URL in instanceToPlain, whatever class @Type or targetMaps give', async () => {
    class Visit {
      @Type(() => Moment)
      at: unknown;

      @Type(() => Link)
      page: unknown;

      day: unknown;
    }
    const targetMaps = [{ target: Visit, properties: { day: Stamp } }];
    const moment = Object.assign(new Moment(time), fields);
    const link = Object.assign(new Link('https://example.com/a'), fields);
    const date = new Date(time);

    for (const values of [
      { at: moment, page: link, day: moment },
      { at: date, page: new URL('https://example.com/a'), day: date },
    ]) {
      const visit = Object.assign(new Visit(), values);
      for (const plain of [instanceToPlain(visit, { targetMaps }), await instanceToPlainAsync(visit, { targetMaps })]) {
        expect(Object.getPrototypeOf(plain.at)).toBe(Date.prototype);
        expect(Object.getPrototypeOf(plain.day)).toBe(Date.prototype);
        expect(Object.getPrototypeOf(plain.page)).toBe(URL.prototype);
        expect(plain).toEqual({ at: date, page: new URL('https://example.com/a'), day: date });
        expect([plain.at, plain.day, plain.page].flatMap(value => Object.keys(value as object))).toEqual([]);
      }
      // targetMaps give the subclass to the other transformations.
      expect(instanceToInstance(visit, { targetMaps }).day).toBeInstanceOf(Stamp);
      expect(plainToInstance(Visit, values, { targetMaps }).day).toBeInstanceOf(Stamp);
    }
    // A string that the subclass of URL would take stays a string, as one that the subclass of Date would take does.
    const strings = { at: '2026-12-16T10:00:00Z', page: 'https://example.com/a' };
    expect(instanceToPlain(Object.assign(new Visit(), strings))).toMatchObject(strings);
  });

  it('leaves what a @Transform gives instanceToPlain as it is, beside a @Type with a subclass of Date', async () => {
    class Log {
      @Type(() => Moment)
      @Transform(({ value }) => (value as Date).getTime(), { toPlainOnly: true })
      at: unknown;
    }
    const log = Object.assign(new Log(), { at: new Moment(time) });

    expect(instanceToPlain(log)).toEqual({ at: time });
    await expect(instanceToPlainAsync(log)).resolves.toEqual({ at: time });
    expect(plainToInstance(Log, { at: time }).at).toBeInstanceOf(Moment);
  });

  it.each<[string, unknown]>([
    ['a string that is no date-time', 'not a date'],
    ['a date without a time', '2026-12-16'],
    ['a date-time without an offset', '2026-12-16T10:00:00'],
    ['a number out of the range of dates', 8.64e15 + 1],
    ['a boolean', true],
  ])('leaves %s given to @Type(() => SubclassOfDate) as it is', async (_name, at) => {
    expect(plainToInstance(Event, { at }).at).toBe(at);
    expect((await plainToInstanceAsync(Event, { at })).at).toBe(at);
    expect(plainToInstance(Moment, at)).toBe(at);
    await expect(plainToInstanceAsync(Moment, at)).resolves.toBe(at);
  });

  it('copies an object that is no date, given to @Type(() => SubclassOfDate), as an object without a class', async () => {
    const at = { time: 0 };

    for (const copy of [plainToInstance(Event, { at }).at, (await plainToInstanceAsync(Event, { at })).at]) {
      expect(copy).toStrictEqual(at);
      expect(copy).not.toBe(at);
    }
  });

  it('copies a date into the subclass of @Type(() => SubclassOfDate), with the properties of a subclass instance', async () => {
    class Instant extends Date {
      label: unknown;
    }
    const date = new Date(time);
    const moment = Object.assign(new Moment(time), fields);
    const instant = Object.assign(new Instant(time), fields);

    for (const [at, hasProperties] of [
      [date, false],
      [moment, true],
      [instant, true],
    ] as const) {
      const instance = (): Event => Object.assign(new Event(), { at });
      for (const event of [
        plainToInstance(Event, { at }),
        await plainToInstanceAsync(Event, { at }),
        instanceToInstance(instance()),
        await instanceToInstanceAsync(instance()),
      ]) {
        const copy = event.at as Moment;
        expect(copy).toBeInstanceOf(Moment);
        expect(copy).not.toBe(at);
        expect(copy.getTime()).toBe(time);
        expect(copy.secret).toBe('unset');
        // The decorators of Moment apply to the properties of the copy, whatever the class of the date.
        expect(copy.label).toBe(hasProperties ? 'FIRST' : undefined);
        expect(copy.owner).toEqual(hasProperties ? { name: 'Ada' } : undefined);
      }
    }
  });

  it('copies a date or a URL given to @Type(() => Date) or @Type(() => URL) into Date or URL, without its properties', async () => {
    const moment = Object.assign(new Moment(time), fields);
    const link = Object.assign(new Link('https://example.com/a'), fields);
    const event = Object.assign(new Event(), { day: moment, link });

    for (const copy of [
      plainToInstance(Event, { day: moment, link }),
      await plainToInstanceAsync(Event, { day: moment, link }),
      instanceToInstance(event),
      await instanceToInstanceAsync(event),
    ]) {
      expect(Object.getPrototypeOf(copy.day)).toBe(Date.prototype);
      expect((copy.day as Date).getTime()).toBe(time);
      expect(Object.getPrototypeOf(copy.link)).toBe(URL.prototype);
      expect((copy.link as URL).href).toBe('https://example.com/a');
      // The properties are those of the subclass, which such a copy is no instance of.
      expect(Object.keys(copy.day as object)).toEqual([]);
      expect(Object.keys(copy.link as object)).toEqual([]);
    }
    for (const plain of [instanceToPlain(event), await instanceToPlainAsync(event)]) {
      expect(Object.getPrototypeOf(plain.day)).toBe(Date.prototype);
      expect(Object.getPrototypeOf(plain.link)).toBe(URL.prototype);
      expect(Object.keys(plain.day as object)).toEqual([]);
      expect(Object.keys(plain.link as object)).toEqual([]);
    }
  });

  it('copies a date or a URL given to plainToInstance with the class of a subclass, or with Date or URL', async () => {
    const moment = Object.assign(new Moment(time), fields);
    const link = Object.assign(new Link('https://example.com/a'), fields);

    for (const [copies, bases] of [
      [
        [plainToInstance(Moment, moment), plainToInstance(Link, link)],
        [plainToInstance(Date, moment), plainToInstance(URL, link)],
      ],
      [
        [await plainToInstanceAsync(Moment, moment), await plainToInstanceAsync(Link, link)],
        [await plainToInstanceAsync(Date, moment), await plainToInstanceAsync(URL, link)],
      ],
    ] as const) {
      expect(copies[0]).toBeInstanceOf(Moment);
      expect(copies[1]).toBeInstanceOf(Link);
      for (const copy of copies)
        expect(copy).toMatchObject({ secret: 'unset', label: 'FIRST', owner: { name: 'Ada' } });
      expect(Object.getPrototypeOf(bases[0])).toBe(Date.prototype);
      expect(Object.getPrototypeOf(bases[1])).toBe(URL.prototype);
      for (const copy of bases) expect(Object.keys(copy as object)).toEqual([]);
    }
  });

  it('keeps the class of a date or a URL given to a class of another kind, which does not convert it', async () => {
    class Mixed {
      @Type(() => Link)
      date: unknown;

      @Type(() => Moment)
      url: unknown;

      @Type(() => Number)
      count: unknown;

      @Type(() => Owner)
      owner: unknown;
    }
    const moment = new Moment(time);
    const link = new Link('https://example.com/a');
    const source = { date: moment, url: link, count: moment, owner: link };
    const instance = Object.assign(new Mixed(), { date: moment, url: link });

    for (const mixed of [plainToInstance(Mixed, source), await plainToInstanceAsync(Mixed, source)]) {
      expect(mixed.date).toBeInstanceOf(Moment);
      expect(mixed.url).toBeInstanceOf(Link);
      expect(mixed.count).toBeInstanceOf(Moment);
      expect(mixed.owner).toBeInstanceOf(Link);
    }
    for (const plain of [instanceToPlain(instance), await instanceToPlainAsync(instance)]) {
      expect(Object.getPrototypeOf(plain.date)).toBe(Date.prototype);
      expect(Object.getPrototypeOf(plain.url)).toBe(URL.prototype);
    }
  });

  it('copies an instance whose prototype names a class of another kind into Date or URL', async () => {
    // A prototype that inherits from the one of Date or URL, and whose constructor is Object.
    const withObjectPrototype = <T extends object>(value: T): T => {
      const prototype: unknown = Object.getPrototypeOf(value);
      Object.setPrototypeOf(value, Object.create(prototype as object, { constructor: { value: Object } }));
      return value;
    };
    const date = withObjectPrototype(Object.assign(new Date(time), { label: 'first' }));
    const url = withObjectPrototype(Object.assign(new URL('https://example.com/a'), { label: 'first' }));

    for (const [value, base] of [
      [date, Date],
      [url, URL],
    ] as const) {
      for (const copy of [
        instanceToInstance(value),
        await instanceToInstanceAsync(value),
        plainToInstance(Holder, { value }).value,
        (await plainToInstanceAsync(Holder, { value })).value,
      ]) {
        expect(Object.getPrototypeOf(copy)).toBe(base.prototype);
        expect(Object.keys(copy as object)).toEqual([]);
        expect(String(copy)).toBe(String(value));
      }
    }
  });

  it('takes the time of a date whose class gives another valueOf and getTime, or that a proxy stands for', async () => {
    /** Compares by the day. */
    class Ordinal extends Date {
      override valueOf(): number {
        return Math.floor(super.valueOf() / 86_400_000);
      }

      override getTime(): number {
        return this.valueOf();
      }
    }
    const proxy = new Proxy(new Date(time), {
      get(target, key): unknown {
        const member: unknown = Reflect.get(target, key);
        return typeof member === 'function' ? (member.bind(target) as unknown) : member;
      },
    });

    for (const [value, cls] of [
      [new Ordinal(time), Ordinal],
      [proxy, Date],
    ] as const) {
      for (const copy of [
        instanceToInstance(value),
        await instanceToInstanceAsync(value),
        plainToInstance(Holder, { value }).value as Date,
      ]) {
        expect(Object.getPrototypeOf(copy)).toBe(cls.prototype);
        expect(copy.toISOString()).toBe('2026-12-16T10:00:00.000Z');
      }
      expect(instanceToPlain({ value })).toStrictEqual({ value: new Date(time) });
      expect(plainToInstance(Event, { at: value }).at).toEqual(new Moment(time));
    }
  });

  it('leaves the discriminator property out of the copy of an instance of a subclass, in plainToInstance', async () => {
    class Entry {
      @Type(() => Date, { discriminator: { property: 'kind', subTypes: [{ value: Moment, name: 'moment' }] } })
      at: unknown;
    }
    class KeptEntry {
      @Type(() => Date, {
        discriminator: { property: 'kind', subTypes: [{ value: Moment, name: 'moment' }] },
        keepDiscriminatorProperty: true,
      })
      at: unknown;
    }
    const at = Object.assign(new Moment(time), { kind: 'moment', label: 'first' });

    for (const entry of [plainToInstance(Entry, { at }), await plainToInstanceAsync(Entry, { at })]) {
      expect(entry.at).toBeInstanceOf(Moment);
      expect(entry.at).toMatchObject({ label: 'FIRST' });
      expect(Object.hasOwn(entry.at as object, 'kind')).toBe(false);
    }
    expect(plainToInstance(KeptEntry, { at }).at).toMatchObject({ kind: 'moment', label: 'FIRST' });
    // instanceToInstance leaves out no property for its name.
    const entry = Object.assign(new Entry(), { at });
    for (const copy of [instanceToInstance(entry), await instanceToInstanceAsync(entry)]) {
      expect(copy.at).toMatchObject({ kind: 'moment', label: 'FIRST' });
    }
  });

  it('counts an instance of a subclass as a level of the maxDepth option, where it gets its own properties', async () => {
    type Run = (value: object, maxDepth: number) => unknown;
    // The value is in a nested object: with the object that holds that one, it is at the third level.
    const copies: Run[] = [
      (value, maxDepth) => instanceToInstance({ nested: { value } }, { maxDepth }),
      (value, maxDepth) => instanceToInstanceAsync({ nested: { value } }, { maxDepth }),
      (value, maxDepth) => plainToInstance(Holder, { value: { value } }, { maxDepth }),
      (value, maxDepth) => plainToInstanceAsync(Holder, { value: { value } }, { maxDepth }),
    ];
    const toPlain: Run[] = [
      (value, maxDepth) => instanceToPlain({ nested: { value } }, { maxDepth }),
      (value, maxDepth) => instanceToPlainAsync({ nested: { value } }, { maxDepth }),
    ];
    const result = (run: Run, value: object, maxDepth: number): Promise<unknown> =>
      Promise.resolve().then(() => run(value, maxDepth));

    for (const value of [new Moment(time), new Link('https://example.com/a')]) {
      for (const run of copies) {
        await expect(result(run, value, 2)).rejects.toThrow(MaxDepthExceededError);
        await expect(result(run, value, 3)).resolves.toBeDefined();
      }
      // instanceToPlain gives the copies no properties: they are no level.
      for (const run of toPlain) await expect(result(run, value, 2)).resolves.toBeDefined();
    }
    // Nor are the dates and URLs of Date and URL themselves.
    for (const value of [new Date(time), new URL('https://example.com/a')]) {
      for (const run of [...copies, ...toPlain]) await expect(result(run, value, 2)).resolves.toBeDefined();
    }
  });

  it('counts each instance of a subclass in a value once, and copies one that is there twice each time', async () => {
    const moment = Object.assign(new Moment(time), { label: 'first' });
    const link = Object.assign(new Link('https://example.com/a'), { label: 'second' });
    const list = [moment, link, moment, link];
    const summary = (copies: readonly (Moment | Link)[]): unknown[] =>
      copies.map(copy => [copy.constructor, copy.valueOf(), copy.label]);
    const expected = [
      [Moment, time, 'FIRST'],
      [Link, link, 'SECOND'],
      [Moment, time, 'FIRST'],
      [Link, link, 'SECOND'],
    ];

    // The array is the first level and each instance the second, however many the array has. An instance is a circular
    // reference only within its own properties.
    for (const options of [{ maxDepth: 2 }, { maxDepth: 2, enableCircularCheck: true }]) {
      for (const copies of [instanceToInstance(list, options), await instanceToInstanceAsync(list, options)]) {
        expect(summary(copies)).toEqual(expected);
        expect(new Set([...list, ...copies]).size).toBe(6);
      }
    }
  });

  it('is no level of the maxDepth option for a plain Date or URL that @Type converts into a subclass', async () => {
    class Visit {
      @Type(() => Moment)
      at: unknown;

      @Type(() => Link)
      page: unknown;
    }
    const source = { at: new Date(time), page: new URL('https://example.com/a') };

    for (const visit of [
      plainToInstance(Visit, source, { maxDepth: 1 }),
      await plainToInstanceAsync(Visit, source, { maxDepth: 1 }),
      instanceToInstance(Object.assign(new Visit(), source), { maxDepth: 1 }),
      await instanceToInstanceAsync(Object.assign(new Visit(), source), { maxDepth: 1 }),
    ]) {
      expect(visit.at).toBeInstanceOf(Moment);
      expect(visit.page).toBeInstanceOf(Link);
    }
  });

  describe('of a class whose constructor changes the time value or the href', () => {
    /** Takes no time value: each new instance has the current time. */
    class Today extends Date {
      constructor() {
        super();
      }
    }

    /** Takes a year, a month and a day. */
    class Day extends Date {
      constructor(year: number, month: number, day: number) {
        super(Date.UTC(year, month - 1, day));
      }
    }

    /** Takes seconds. */
    class Seconds extends Date {
      constructor(seconds: number) {
        super(seconds * 1000);
      }
    }

    /** Takes the name of a repository. */
    class Repository extends URL {
      constructor(name: string) {
        super(`https://git.example.com/${name}`);
      }
    }

    /** Takes a time value and moves it to the start of its day. */
    class StartOfDay extends Date {
      constructor(time: number) {
        super(time);
        this.setUTCHours(0, 0, 0, 0);
      }
    }

    /** Takes a URL and drops its fragment. */
    class Resource extends URL {
      constructor(href: string) {
        super(href);
        this.hash = '';
      }
    }

    const today = new Today();
    today.setTime(time);

    /** The time value of a date or the `href` of a URL. */
    const contents = (value: Date | URL): number | string => (value instanceof Date ? value.getTime() : value.href);

    it.each<[string, Date | URL, string, () => ClassConstructor<Date | URL>]>([
      ['takes no argument', today, 'time value', () => Date],
      ['takes the fields of a date', new Day(2026, 12, 16), 'time value', () => Date],
      ['takes seconds', new Seconds(time / 1000), 'time value', () => Date],
      ['takes a name', new Repository('ct'), 'href', () => URL],
    ])('throws a TypeError for one that %s, and @Type copies it into Date or URL', async (_name, value, part, base) => {
      class Own {
        @Type(() => value.constructor as ClassConstructor<Date | URL>)
        value: unknown;
      }
      class Base {
        @Type(base)
        value: unknown;
      }
      const message =
        `The constructor of ${value.constructor.name} gave the copy of an instance another ${part}: it must take the ` +
        `${part} as its first argument and keep it, as that of ${base().name} does. @Type(() => ${base().name}) on ` +
        `the property gives a ${base().name} instead.`;
      const own = Object.assign(new Own(), { value });
      const copies: (() => unknown)[] = [
        () => instanceToInstance(value),
        () => instanceToInstanceAsync(value),
        () => instanceToInstance([value]),
        () => plainToInstance(Holder, { value }),
        () => plainToInstanceAsync(Holder, { value }),
        // The class that @Type gives is the one of the value.
        () => plainToInstance(Own, { value }),
        () => instanceToInstance(own),
      ];

      for (const copy of copies) {
        const result = Promise.resolve().then(copy);
        await expect(result).rejects.toThrow(TypeError);
        await expect(result).rejects.toThrow(message);
      }
      for (const { value: copy } of [
        plainToInstance(Base, { value }),
        instanceToInstance(Object.assign(new Base(), { value })),
      ]) {
        expect(Object.getPrototypeOf(copy)).toBe(base().prototype);
        expect(contents(copy as Date | URL)).toBe(contents(value));
      }
      // instanceToPlain never calls the constructor.
      for (const plain of [instanceToPlain({ value }), instanceToPlain(own)]) {
        expect(Object.getPrototypeOf(plain.value)).toBe(base().prototype);
        expect(contents(plain.value as Date | URL)).toBe(contents(value));
      }
    });

    it('leaves a value that it makes an invalid date of as it is, for the validation to reject', async () => {
      class Booking {
        @Type(() => Day)
        day: unknown;
      }
      const moment = Object.assign(new Moment(time), { label: 'first' });

      for (const day of ['2026-12-16T10:00:00Z', time]) {
        expect(plainToInstance(Booking, { day }).day).toBe(day);
        expect((await plainToInstanceAsync(Booking, { day })).day).toBe(day);
        expect(plainToInstance(Day, day)).toBe(day);
      }
      // A date keeps its class, as one given to a class of another kind does.
      for (const copy of [
        plainToInstance(Booking, { day: moment }).day,
        instanceToInstance(Object.assign(new Booking(), { day: moment })).day,
      ]) {
        expect(copy).toBeInstanceOf(Moment);
        expect(copy).not.toBe(moment);
        expect(copy).toMatchObject({ label: 'FIRST' });
      }
      expect(plainToInstance(Booking, { day: new Date(time) }).day).toStrictEqual(new Date(time));
    });

    it('copies an instance that its constructor leaves as it is, and converts any other value as it does', async () => {
      class Converted {
        @Type(() => StartOfDay)
        day: unknown;

        @Type(() => Resource)
        resource: unknown;
      }
      const day = new StartOfDay(time);
      const resource = new Resource('https://example.com/a#b');

      for (const value of [day, resource]) {
        for (const copy of [instanceToInstance(value), await instanceToInstanceAsync(value)]) {
          expect(copy).toBeInstanceOf(value.constructor);
          expect(copy).not.toBe(value);
          expect(contents(copy)).toBe(contents(value));
        }
      }
      for (const [at, page] of [
        ['2026-12-16T10:00:00Z', 'https://example.com/a#b'],
        [new Date(time), new URL('https://example.com/a#b')],
        [new Moment(time), new Link('https://example.com/a#b')],
      ]) {
        const converted = plainToInstance(Converted, { day: at, resource: page });
        expect(converted.day).toBeInstanceOf(StartOfDay);
        expect((converted.day as Date).toISOString()).toBe('2026-12-16T00:00:00.000Z');
        expect(converted.resource).toBeInstanceOf(Resource);
        expect((converted.resource as URL).href).toBe('https://example.com/a');
      }
    });

    it('copies a URL whose href URL itself reads as another one', async () => {
      for (const value of [new URL('http://localhost/a'), new Link('http://localhost/a')]) {
        value.protocol = 'file:';

        for (const copy of [instanceToInstance(value), await instanceToInstanceAsync(value)]) {
          expect(copy).toBeInstanceOf(value.constructor);
          expect([value.href, copy.href]).toEqual(['file://localhost/a', 'file:///a']);
        }
      }
    });

    it('copies an invalid date, whose time value is NaN', async () => {
      for (const copy of [
        instanceToInstance(new Moment(Number.NaN)),
        await instanceToInstanceAsync(new Moment(Number.NaN)),
      ]) {
        expect(copy).toBeInstanceOf(Moment);
        expect(copy.getTime()).toBeNaN();
      }
    });
  });
});
