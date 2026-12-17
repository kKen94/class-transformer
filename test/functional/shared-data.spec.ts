import * as api from '../../src/index';
import {
  defaultMetadataStorage,
  Exclude,
  Expose,
  instanceToPlain,
  plainToInstance,
  Transform,
  TransformationType,
  Type,
} from '../../src/index';
import type {
  AnyClass,
  ClassTransformerSharedData,
  DecoratorEntry,
  ExcludeMetadata,
  ExposeMetadata,
  TransformFnParams,
  TransformMetadata,
  TypeMetadata,
} from '../../src/index';

// The metadata that class-transformer shares with its other copies and with other libraries, such as the mapped types of
// @kken94/class-validator, and the rules by which a class reads it, as the README documents them.
const KEY = Symbol.for('@kken94/class-transformer.metadata-storage.v1');
const ENTRIES = Symbol.for('@kken94/class-transformer.decorator-entries.v1');
// The library defines Symbol.metadata where the runtime lacks it.
const METADATA = Reflect.get(Symbol, 'metadata') as symbol;

type Api = typeof api;
type Kind = DecoratorEntry['kind'];
type AnyRecord = TypeMetadata | TransformMetadata | ExposeMetadata | ExcludeMetadata;

function sharedData(): ClassTransformerSharedData {
  return Reflect.get(globalThis, KEY) as ClassTransformerSharedData;
}

/** Loads another copy of the library, with modules of its own, as a second build or a second install would be. */
async function loadCopy(): Promise<Api> {
  let copy: Api | undefined;
  await jest.isolateModulesAsync(async () => {
    copy = await import('../../src/index');
  });
  if (copy === undefined) throw new Error('The copy did not load.');
  return copy;
}

/** Runs a function with another value under the key of the shared data, as if another copy had left it there. */
async function withGlobalValue(value: unknown, run: () => Promise<void>): Promise<void> {
  const original: unknown = Reflect.get(globalThis, KEY);
  Reflect.set(globalThis, KEY, value);
  try {
    await run();
  } finally {
    Reflect.set(globalThis, KEY, original);
  }
}

/**
 * Gives a class decorator metadata of its own holding the entries given, as a library that makes classes does: the
 * metadata object inherits from the one of the parent, as the one of a decorated class does.
 */
function setEntries(cls: AnyClass, entries: unknown): void {
  const parent: unknown = Reflect.get(Object.getPrototypeOf(cls) as object, METADATA);
  const metadata: object = Object.create(typeof parent === 'object' ? parent : null) as object;
  if (entries !== undefined) Reflect.set(metadata, ENTRIES, entries);
  Object.defineProperty(cls, METADATA, { value: metadata, configurable: true, enumerable: true, writable: true });
}

function append(label: string): (params: TransformFnParams) => string {
  return ({ value }) => `${String(value)}>${label}`;
}

describe('shared data', () => {
  beforeEach(() => {
    defaultMetadataStorage.clear();
  });

  it('is a plain object of version 1 with four maps, on the global object', () => {
    const data = sharedData();

    expect(Object.getPrototypeOf(data)).toBe(Object.prototype);
    expect(data.version).toBe(1);
    for (const map of [data.types, data.transforms, data.exposes, data.excludes]) expect(map).toBeInstanceOf(Map);
  });

  it('holds what the methods of the storage add, by class and property', () => {
    class Photo {}
    class User {}
    const type: TypeMetadata = {
      target: User,
      propertyName: 'photo',
      reflectedType: undefined,
      typeFunction: () => Photo,
      options: {},
    };
    const transforms: TransformMetadata[] = [
      { target: User, propertyName: 'name', transformFn: append('bottom'), options: {} },
      { target: User, propertyName: 'name', transformFn: append('top'), options: { toClassOnly: true } },
    ];
    const expose: ExposeMetadata = { target: User, propertyName: 'name', options: { name: 'full_name' } };
    const exclude: ExcludeMetadata = { target: User, propertyName: undefined, options: {} };

    defaultMetadataStorage.addTypeMetadata(type);
    for (const metadata of transforms) defaultMetadataStorage.addTransformMetadata(metadata);
    defaultMetadataStorage.addExposeMetadata(expose);
    defaultMetadataStorage.addExcludeMetadata(exclude);

    const data = sharedData();
    expect(data.types.get(User)).toEqual(new Map([['photo', type]]));
    expect(data.transforms.get(User)).toEqual(new Map([['name', transforms]]));
    expect(data.exposes.get(User)).toEqual(new Map([['name', expose]]));
    expect(data.excludes.get(User)).toEqual(new Map([[undefined, exclude]]));
  });

  it('empties its maps on clear(), without replacing them', () => {
    class User {}
    const data = sharedData();
    const maps = () => [data.types, data.transforms, data.exposes, data.excludes];
    const before = maps();
    const storage = defaultMetadataStorage;
    storage.addTypeMetadata({
      target: User,
      propertyName: 'name',
      reflectedType: undefined,
      typeFunction: () => String,
      options: {},
    });
    storage.addTransformMetadata({ target: User, propertyName: 'name', transformFn: append('x'), options: {} });
    storage.addExposeMetadata({ target: User, propertyName: 'name', options: {} });
    storage.addExcludeMetadata({ target: User, propertyName: 'password', options: {} });
    for (const map of before) expect(map.size).toBe(1);

    storage.clear();

    expect(sharedData()).toBe(data);
    maps().forEach((map, index) => {
      expect(map).toBe(before[index]);
      expect(map.size).toBe(0);
    });
  });

  it('applies the metadata added after a class was transformed to the next transformation', () => {
    class User {
      name: string;
    }
    expect(plainToInstance(User, { name: 'Umed' }).name).toBe('Umed');

    defaultMetadataStorage.addTransformMetadata({
      target: User,
      propertyName: 'name',
      transformFn: append('trimmed'),
      options: {},
    });

    expect(plainToInstance(User, { name: 'Umed' }).name).toBe('Umed>trimmed');
  });

  it('applies what another library writes in the maps once it increments the revision', () => {
    class User {
      name: string;
    }
    expect(plainToInstance(User, { name: 'Umed' }).name).toBe('Umed');

    const data = sharedData();
    const transform: TransformMetadata = { target: User, propertyName: 'name', transformFn: append('x'), options: {} };
    data.transforms.set(User, new Map([['name', [transform]]]));
    data.revision++;

    expect(plainToInstance(User, { name: 'Umed' }).name).toBe('Umed>x');
  });
});

describe('decorator entries written by another library', () => {
  class Photo {
    url: string;
  }

  /** The entries of a class with a renamed, a typed, an excluded and a transformed property, and @Exclude() on it. */
  const entries: DecoratorEntry[] = [
    { kind: 'exclude', metadata: { propertyName: undefined, options: {} } },
    { kind: 'expose', metadata: { propertyName: 'email', options: { name: 'email_address' } } },
    { kind: 'expose', metadata: { propertyName: 'photo', options: {} } },
    {
      kind: 'type',
      metadata: { propertyName: 'photo', reflectedType: undefined, typeFunction: () => Photo, options: {} },
    },
    { kind: 'expose', metadata: { propertyName: 'password', options: {} } },
    { kind: 'exclude', metadata: { propertyName: 'password', options: { toPlainOnly: true } } },
    { kind: 'expose', metadata: { propertyName: 'name', options: {} } },
    // In the order the decorators run, from the bottom up.
    { kind: 'transform', metadata: { propertyName: 'name', transformFn: append('bottom'), options: {} } },
    { kind: 'transform', metadata: { propertyName: 'name', transformFn: append('top'), options: {} } },
  ];

  const plain = {
    name: 'Umed',
    email_address: 'umed@example.com',
    photo: { url: 'me.jpg' },
    password: 'secret',
    extra: 'left out',
  };

  it('transform a class as the equivalent decorators do', () => {
    class Made {
      name: string;
      email: string;
      photo: Photo;
      password: string;
    }
    setEntries(Made, entries);

    @Exclude()
    class Decorated {
      @Expose()
      @Transform(append('top'))
      @Transform(append('bottom'))
      name: string;

      @Expose({ name: 'email_address' })
      email: string;

      @Expose()
      @Type(() => Photo)
      photo: Photo;

      @Expose()
      @Exclude({ toPlainOnly: true })
      password: string;
    }

    const made = plainToInstance(Made, plain);
    const decorated = plainToInstance(Decorated, plain);

    expect(made).toEqual(decorated);
    expect(made).toEqual({
      name: 'Umed>top>bottom',
      email: 'umed@example.com',
      photo: { url: 'me.jpg' },
      password: 'secret',
    });
    expect(made.photo).toBeInstanceOf(Photo);
    expect(instanceToPlain(made)).toEqual(instanceToPlain(decorated));
    expect(instanceToPlain(made)).toEqual({
      name: 'Umed>top>bottom>top>bottom',
      email_address: 'umed@example.com',
      photo: { url: 'me.jpg' },
    });
  });

  it.each([
    ['entries that are not an array', 'entries'],
    ['an entry that is not an object', ['expose']],
    ['an entry without its kind', [{ metadata: { propertyName: 'name', options: {} } }]],
    ['an entry without its metadata', [{ kind: 'expose' }]],
    ['an entry of an unknown kind', [{ kind: 'validate', metadata: { propertyName: 'name', options: {} } }]],
    ['an entry whose metadata is not an object', [{ kind: 'expose', metadata: null }]],
    ['an entry without options', [{ kind: 'expose', metadata: { propertyName: 'name' } }]],
    ['a type without a type function', [{ kind: 'type', metadata: { propertyName: 'photo', options: {} } }]],
    [
      'a transform without a property',
      [{ kind: 'transform', metadata: { propertyName: undefined, transformFn: append('x'), options: {} } }],
    ],
  ])('refuse %s with a TypeError', (_name, written) => {
    class Made {
      name: string;
    }
    setEntries(Made, written);

    expect(() => plainToInstance(Made, { name: 'Umed' })).toThrow(TypeError);
  });
});

/**
 * The rules of the README, written out: the chain of a class, its own records (the shared data, then its entries),
 * the nearest class that has a record, the transforms of the whole chain, and the strategy of the nearest class that
 * sets one.
 */
const reference = {
  chain(cls: AnyClass): AnyClass[] {
    const chain = [cls];
    for (
      let base: unknown = Object.getPrototypeOf(cls);
      typeof base === 'function' && base.prototype !== undefined;
      base = Object.getPrototypeOf(base)
    ) {
      chain.push(base as AnyClass);
    }
    return chain;
  },

  own(cls: AnyClass, kind: Kind, propertyName: string | undefined): AnyRecord[] {
    const data = sharedData();
    const maps = { type: data.types, transform: data.transforms, expose: data.exposes, exclude: data.excludes };
    const fromMap: unknown = (maps[kind] as Map<AnyClass, Map<string | undefined, unknown>>)
      .get(cls)
      ?.get(propertyName);
    // A copy: the list of the shared data stays as it is.
    const records = (Array.isArray(fromMap) ? [...fromMap] : fromMap === undefined ? [] : [fromMap]) as AnyRecord[];
    const metadata: unknown = Object.hasOwn(cls, METADATA) ? Reflect.get(cls, METADATA) : undefined;
    const entries = (
      typeof metadata === 'object' && metadata !== null && Object.hasOwn(metadata, ENTRIES)
        ? Reflect.get(metadata, ENTRIES)
        : []
    ) as DecoratorEntry[];
    for (const entry of entries) {
      if (entry.kind === kind && entry.metadata.propertyName === propertyName) {
        records.push({ ...entry.metadata, target: cls });
      }
    }
    return records;
  },

  nearest(cls: AnyClass, kind: Kind, propertyName: string): AnyRecord | undefined {
    for (const member of reference.chain(cls)) {
      const records = reference.own(member, kind, propertyName);
      if (records.length > 0) return records.at(-1);
    }
    return undefined;
  },

  transforms(cls: AnyClass, propertyName: string, type: TransformationType): AnyRecord[] {
    const list = reference.chain(cls).flatMap(member => reference.own(member, 'transform', propertyName));
    return list.reverse().filter(record => {
      const { toClassOnly, toPlainOnly } = record.options as { toClassOnly?: boolean; toPlainOnly?: boolean };
      if (toClassOnly === true && toPlainOnly === true) return true;
      if (toClassOnly === true) return type !== TransformationType.CLASS_TO_PLAIN;
      if (toPlainOnly === true) return type === TransformationType.CLASS_TO_PLAIN;
      return true;
    });
  },

  strategy(cls: AnyClass): 'excludeAll' | 'exposeAll' | 'none' {
    for (const member of reference.chain(cls)) {
      const exclude = reference.own(member, 'exclude', undefined).length > 0;
      const expose = reference.own(member, 'expose', undefined).length > 0;
      if (exclude !== expose) return exclude ? 'excludeAll' : 'exposeAll';
      if (exclude) return 'none';
    }
    return 'none';
  },
};

describe('the resolution of the metadata of a hierarchy', () => {
  class Base {}
  class Middle extends Base {}
  class Leaf extends Middle {}
  // A class with decorator metadata of its own but no entries: it must not read the entries of its parent as its own.
  class Empty extends Leaf {}
  // A class with no strategy of its own: it takes the one of Middle, its nearest ancestor that sets one.
  class Branch extends Middle {}
  const classes: [string, AnyClass][] = [
    ['Base', Base],
    ['Middle', Middle],
    ['Leaf', Leaf],
    ['Empty', Empty],
    ['Branch', Branch],
  ];
  const properties = ['name', 'age', 'secret', 'nickname'];

  beforeEach(() => {
    defaultMetadataStorage.clear();
    const storage = defaultMetadataStorage;
    const typeOf = (target: AnyClass, propertyName: string, cls: AnyClass): TypeMetadata => ({
      target,
      propertyName,
      reflectedType: undefined,
      typeFunction: () => cls,
      options: {},
    });

    storage.addTypeMetadata(typeOf(Base, 'name', String));
    storage.addTransformMetadata({ target: Base, propertyName: 'name', transformFn: append('a'), options: {} });
    storage.addTransformMetadata({ target: Base, propertyName: 'age', transformFn: append('c'), options: {} });
    storage.addExcludeMetadata({ target: Base, propertyName: 'secret', options: {} });
    storage.addExcludeMetadata({ target: Base, propertyName: undefined, options: {} });
    storage.addTransformMetadata({
      target: Base,
      propertyName: 'secret',
      transformFn: append('h'),
      options: { toClassOnly: true, toPlainOnly: true },
    });
    setEntries(Base, [
      { kind: 'expose', metadata: { propertyName: 'name', options: { name: 'full_name' } } },
      {
        kind: 'type',
        metadata: { propertyName: 'age', reflectedType: undefined, typeFunction: () => Number, options: {} },
      },
      { kind: 'transform', metadata: { propertyName: 'age', transformFn: append('b'), options: {} } },
    ]);

    storage.addExposeMetadata({ target: Middle, propertyName: 'name', options: { name: 'nom', toClassOnly: true } });
    setEntries(Middle, [
      {
        kind: 'transform',
        metadata: { propertyName: 'name', transformFn: append('d'), options: { toPlainOnly: true } },
      },
      { kind: 'exclude', metadata: { propertyName: 'age', options: { toPlainOnly: true } } },
      // A property whose only transform applies toward plain objects.
      {
        kind: 'transform',
        metadata: { propertyName: 'nickname', transformFn: append('i'), options: { toPlainOnly: true } },
      },
      { kind: 'expose', metadata: { propertyName: undefined, options: {} } },
    ]);

    storage.addTypeMetadata(typeOf(Leaf, 'name', String));
    storage.addTransformMetadata({
      target: Leaf,
      propertyName: 'age',
      transformFn: append('e'),
      options: { toPlainOnly: true },
    });
    storage.addExcludeMetadata({ target: Leaf, propertyName: undefined, options: {} });
    setEntries(Leaf, [
      {
        kind: 'type',
        metadata: { propertyName: 'name', reflectedType: undefined, typeFunction: () => Date, options: {} },
      },
      {
        kind: 'transform',
        metadata: { propertyName: 'age', transformFn: append('f'), options: { toClassOnly: true } },
      },
      { kind: 'transform', metadata: { propertyName: 'name', transformFn: append('g'), options: {} } },
      { kind: 'expose', metadata: { propertyName: 'secret', options: {} } },
      { kind: 'expose', metadata: { propertyName: undefined, options: {} } },
    ]);

    setEntries(Empty, undefined);
    setEntries(Branch, []);
  });

  it.each(classes)('of %s agrees with the rules of the README', (_name, cls) => {
    const storage = defaultMetadataStorage;
    for (const property of properties) {
      expect(storage.findTypeMetadata(cls, property)).toEqual(reference.nearest(cls, 'type', property));
      expect(storage.findExposeMetadata(cls, property)).toEqual(reference.nearest(cls, 'expose', property));
      expect(storage.findExcludeMetadata(cls, property)).toEqual(reference.nearest(cls, 'exclude', property));
      for (const type of Object.values(TransformationType)) {
        expect(storage.findTransformMetadatas(cls, property, type)).toEqual(reference.transforms(cls, property, type));
      }
    }
    expect(storage.getStrategy(cls)).toBe(reference.strategy(cls));
  });

  it('applies the transforms of the ancestors first, and those of a class from top to bottom', () => {
    // Base: @Exclude() on the class, and the name exposed as full_name.
    expect(plainToInstance(Base, { full_name: 'x', age: 'y' })).toEqual({ name: 'x>a' });
    // Leaf: @Exclude() and @Expose() on the class, which give no strategy; Middle renames name to nom toward the class,
    // and excludes age toward plain objects.
    expect(plainToInstance(Leaf, { full_name: 'x', nom: 'n', age: 'y' })).toEqual({
      full_name: 'x',
      name: 'n>a>g',
      age: 'y>b>c>f',
    });
    expect(instanceToPlain(Object.assign(new Leaf(), { name: 'x', age: 'y' }))).toEqual({ full_name: 'x>a>d>g' });
  });
});

describe('two copies of the library', () => {
  beforeEach(() => {
    defaultMetadataStorage.clear();
  });

  it('share the data, each with a storage of its own', async () => {
    const copy = await loadCopy();

    expect(copy.defaultMetadataStorage).not.toBe(defaultMetadataStorage);

    class Photo {}
    class Album {
      photo: unknown;
    }
    copy.defaultMetadataStorage.addTypeMetadata({
      target: Album,
      propertyName: 'photo',
      reflectedType: undefined,
      typeFunction: () => Photo,
      options: {},
    });

    expect(sharedData().types.get(Album)?.get('photo')?.target).toBe(Album);
    expect(defaultMetadataStorage.findTypeMetadata(Album, 'photo')?.target).toBe(Album);
    expect(plainToInstance(Album, { photo: {} }).photo).toBeInstanceOf(Photo);
    expect(copy.plainToInstance(Album, { photo: {} }).photo).toBeInstanceOf(Photo);
  });

  it('see the metadata that the other adds or clears after they transformed a class', async () => {
    const copy = await loadCopy();
    class User {
      name: string;
    }
    expect(plainToInstance(User, { name: 'Umed' }).name).toBe('Umed');

    copy.defaultMetadataStorage.addTransformMetadata({
      target: User,
      propertyName: 'name',
      transformFn: append('copy'),
      options: {},
    });
    expect(plainToInstance(User, { name: 'Umed' }).name).toBe('Umed>copy');

    copy.defaultMetadataStorage.clear();
    for (const map of Object.values(sharedData()).filter(value => value instanceof Map)) {
      expect((map as Map<unknown, unknown>).size).toBe(0);
    }
    expect(plainToInstance(User, { name: 'Umed' }).name).toBe('Umed');
  });

  it('use the data that a copy of an earlier 1.x release left, and add to it', async () => {
    class Photo {}
    class Album {
      photo: unknown;
      cover: unknown;
    }
    // The data as the first release of the major version laid it out, with a record of its decorators.
    const older = {
      version: 1,
      types: new Map([
        [
          Album,
          new Map([
            [
              'photo',
              {
                target: Album,
                propertyName: 'photo',
                reflectedType: undefined,
                typeFunction: () => Photo,
                options: {},
              },
            ],
          ]),
        ],
      ]),
      transforms: new Map(),
      exposes: new Map(),
      excludes: new Map(),
    };

    await withGlobalValue(older, async () => {
      const copy = await loadCopy();
      expect(Reflect.get(globalThis, KEY)).toBe(older);
      expect(copy.plainToInstance(Album, { photo: {} }).photo).toBeInstanceOf(Photo);

      copy.defaultMetadataStorage.addTypeMetadata({
        target: Album,
        propertyName: 'cover',
        reflectedType: undefined,
        typeFunction: () => Photo,
        options: {},
      });
      expect(older.types.get(Album)?.get('cover')?.target).toBe(Album);
      expect(copy.plainToInstance(Album, { cover: {} }).cover).toBeInstanceOf(Photo);
      // Each copy has the methods of its own release, whatever the release that created the data.
      expect(copy.defaultMetadataStorage.findExposeMetadata(Album, 'photo')).toBeUndefined();
      expect(copy.defaultMetadataStorage.getStrategy(Album)).toBe('none');
    });
  });

  it.each([
    [
      'a later version',
      { version: 2, types: new Map(), transforms: new Map(), exposes: new Map(), excludes: new Map() },
    ],
    ['a missing map', { version: 1, types: new Map(), transforms: new Map(), exposes: new Map() }],
    ['maps that are not maps', { version: 1, types: {}, transforms: {}, exposes: {}, excludes: {} }],
    ['a value that is not an object', 'storage'],
  ])('refuse to load over %s, and leave it in place', async (_name, value) => {
    await withGlobalValue(value, async () => {
      await expect(loadCopy()).rejects.toThrow(TypeError);
      expect(Reflect.get(globalThis, KEY)).toBe(value);
    });
  });
});
