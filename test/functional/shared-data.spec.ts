import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import * as api from '../../src/index';
import {
  defaultMetadataStorage,
  DiscriminatorError,
  Exclude,
  Expose,
  instanceToPlain,
  MaxDepthExceededError,
  plainToInstance,
  Transform,
  TransformationError,
  TransformationType,
  Type,
} from '../../src/index';
import type { AnyClass, ClassTransformerSharedData, DecoratorEntry, TransformFnParams } from '../../src/index';

// The metadata that class-transformer shares with its other copies and with other libraries, such as the mapped types
// of @kken94/class-validator, and the rules by which a class reads it, as docs/metadata.md documents them.
const KEY = Symbol.for('@kken94/class-transformer.metadata-storage.v2');
const ENTRIES = Symbol.for('@kken94/class-transformer.decorator-entries.v2');
/** Where release 1.x keeps its own. */
const RELEASE_1_KEY = Symbol.for('@kken94/class-transformer.metadata-storage.v1');
const RELEASE_1_ENTRIES = Symbol.for('@kken94/class-transformer.decorator-entries.v1');
// The library defines Symbol.metadata where the runtime lacks it.
const METADATA = Reflect.get(Symbol, 'metadata') as symbol;

type Api = typeof api;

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
function setEntries(cls: AnyClass, entries: unknown, key: symbol = ENTRIES): void {
  const parent: unknown = Reflect.get(Object.getPrototypeOf(cls) as object, METADATA);
  const metadata: object = Object.create(typeof parent === 'object' ? parent : null) as object;
  if (entries !== undefined) Reflect.set(metadata, key, entries);
  Object.defineProperty(cls, METADATA, { value: metadata, configurable: true, enumerable: true, writable: true });
}

/** Writes the entries of a class in the shared data, as a library that makes classes does. */
function shareEntries(cls: AnyClass, entries: unknown): void {
  const data = sharedData();
  data.entries.set(cls, entries as DecoratorEntry[]);
  data.revision++;
}

/** The two places where a library writes the entries of a class. */
const places: [string, (cls: AnyClass, entries: unknown) => void][] = [
  ['the shared data', shareEntries],
  ['the decorator metadata of the class', setEntries],
];

/** Runs the garbage collector, which V8 gives to the contexts made once the flag is set. */
function collectGarbage(): void {
  setFlagsFromString('--expose-gc');
  (runInNewContext('gc') as () => void)();
}

function append(label: string): (params: TransformFnParams) => string {
  return ({ value }) => `${String(value)}>${label}`;
}

/** An entry of @Transform that adds a label to the value. */
function transformEntry(propertyName: string, label: string, options = {}): DecoratorEntry {
  return { kind: 'transform', metadata: { propertyName, transformFn: append(label), options } };
}

describe('shared data', () => {
  beforeEach(() => {
    defaultMetadataStorage.clear();
  });

  it('is a plain object of version 2 with the entries of the classes, on the global object', () => {
    const data = sharedData();

    expect(Object.getPrototypeOf(data)).toBe(Object.prototype);
    expect(Object.keys(data)).toEqual(['version', 'revision', 'entries']);
    expect(data.version).toBe(2);
    expect(data.revision).toEqual(expect.any(Number));
    expect(data.entries).toBeInstanceOf(WeakMap);
  });

  it('takes the entries of the decorators called as functions, from the first to the last, one write each', () => {
    class Photo {}
    class User {}
    const { revision } = sharedData();
    const photoType = (): typeof Photo => Photo;
    const trim = append('trim');

    Type(photoType)(User.prototype, 'photo');
    Expose({ name: 'full_name' })(User.prototype, 'name');
    Expose({ name: 'name', toPlainOnly: true })(User.prototype, 'name');
    Transform(trim, { toClassOnly: true })(User.prototype, 'name');
    Exclude()(User);

    expect(sharedData().revision).toBe(revision + 5);
    expect(sharedData().entries.get(User)).toEqual([
      {
        kind: 'type',
        metadata: { propertyName: 'photo', reflectedType: undefined, typeFunction: photoType, options: {} },
      },
      { kind: 'expose', metadata: { propertyName: 'name', options: { name: 'full_name' } } },
      { kind: 'expose', metadata: { propertyName: 'name', options: { name: 'name', toPlainOnly: true } } },
      { kind: 'transform', metadata: { propertyName: 'name', transformFn: trim, options: { toClassOnly: true } } },
      { kind: 'exclude', metadata: { propertyName: undefined, options: {} } },
    ]);
  });

  it('applies a decorator called after a class was transformed to the next transformation', () => {
    class User {
      name: string;
    }
    expect(plainToInstance(User, { name: 'Umed' }).name).toBe('Umed');

    Transform(append('trimmed'))(User.prototype, 'name');

    expect(plainToInstance(User, { name: 'Umed' }).name).toBe('Umed>trimmed');
  });

  it('applies what another library writes once it increments the revision', () => {
    class User {
      name: string;
    }
    expect(plainToInstance(User, { name: 'Umed' }).name).toBe('Umed');

    const data = sharedData();
    data.entries.set(User, [transformEntry('name', 'x')]);
    data.revision++;

    expect(plainToInstance(User, { name: 'Umed' }).name).toBe('Umed>x');
  });

  it('applies the metadata that a class gets after its first use, though its ancestors have none', () => {
    class Contact {
      name = 'Umed';
    }
    class User extends Contact {}
    expect(plainToInstance(User, { name: 'Ada' }).name).toBe('Ada');

    setEntries(User, [transformEntry('name', 'x')]);

    expect(plainToInstance(User, { name: 'Ada' }).name).toBe('Ada>x');
  });

  // The groups of a transformation may come from a request: a class with many of them must not keep a view for each set.
  it('keeps in memory what a class says for the last few sets of groups only', () => {
    class Report {}
    const names = Array.from({ length: 12 }, (_, index) => `g${String(index)}`);
    for (const name of names) Expose({ groups: [name] })(Report.prototype, name);
    const report = new Report();
    const usedMemory = (): number => {
      collectGarbage();
      return process.memoryUsage().heapUsed;
    };
    const before = usedMemory();

    for (let set = 0; set < 2 ** names.length; set++) {
      instanceToPlain(report, { groups: names.filter((_, index) => set & (1 << index)) });
    }

    // What the class says for all the 4096 sets takes some 14 MB.
    expect(usedMemory() - before).toBeLessThan(5_000_000);
    // The class is still in use: the garbage collector would take it, and all of that with it.
    expect(instanceToPlain(report)).toEqual({});
  });

  it('keeps no class alive, though its decorators were read', async () => {
    const makeClass = (): WeakRef<AnyClass> => {
      class Made {
        name: string;
      }
      Expose({ name: 'full_name' })(Made.prototype, 'name');
      expect(plainToInstance(Made, { full_name: 'Umed' }).name).toBe('Umed');
      return new WeakRef(Made);
    };
    const made = makeClass();

    // A WeakRef holds its target until the job that made it ends.
    await new Promise(resolve => setTimeout(resolve));
    collectGarbage();

    expect(made.deref()).toBeUndefined();
  });

  it('gets a new, empty WeakMap on clear(), and a new revision', () => {
    class User {}
    const data = sharedData();
    Expose()(User.prototype, 'name');
    const { entries, revision } = data;

    defaultMetadataStorage.clear();

    expect(sharedData()).toBe(data);
    expect(data.entries).toBeInstanceOf(WeakMap);
    expect(data.entries).not.toBe(entries);
    expect(data.entries.has(User)).toBe(false);
    expect(data.revision).toBe(revision + 1);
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
    transformEntry('name', 'bottom'),
    transformEntry('name', 'top'),
  ];

  const plain = {
    name: 'Umed',
    email_address: 'umed@example.com',
    photo: { url: 'me.jpg' },
    password: 'secret',
    extra: 'left out',
  };

  it.each(places)('transform a class as the equivalent decorators do, from %s', (_name, write) => {
    class Made {
      name: string;
      email: string;
      photo: Photo;
      password: string;
    }
    write(Made, entries);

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

  const wrongEntries: [string, unknown][] = [
    ['entries that are not an array', 'entries'],
    ['an entry that is not an object', ['expose']],
    ['an entry without its kind', [{ metadata: { propertyName: 'name', options: {} } }]],
    ['an entry without its metadata', [{ kind: 'expose' }]],
    ['an entry of an unknown kind', [{ kind: 'validate', metadata: { propertyName: 'name', options: {} } }]],
    ['an entry of the kind toString', [{ kind: 'toString', metadata: { propertyName: 'name', options: {} } }]],
    ['an entry whose metadata is not an object', [{ kind: 'expose', metadata: null }]],
    ['an entry without options', [{ kind: 'expose', metadata: { propertyName: 'name' } }]],
    ['an entry whose property is a symbol', [{ kind: 'expose', metadata: { propertyName: Symbol('x'), options: {} } }]],
    ['a type without a type function', [{ kind: 'type', metadata: { propertyName: 'photo', options: {} } }]],
    ['a transform without a function', [{ kind: 'transform', metadata: { propertyName: 'name', options: {} } }]],
    [
      'a transform without a property',
      [{ kind: 'transform', metadata: { propertyName: undefined, transformFn: append('x'), options: {} } }],
    ],
    ['a discriminator of a property', [{ kind: 'discriminator', metadata: { propertyName: 'kind', options: {} } }]],
  ];

  it.each(
    places.flatMap(([place, write]) => wrongEntries.map(([name, wrong]) => [name, place, wrong, write] as const)),
  )('refuse %s with a TypeError, from %s', (_name, _place, wrong, write) => {
    class Made {
      name: string;
    }
    write(Made, wrong);

    expect(() => plainToInstance(Made, { name: 'Umed' })).toThrow(
      new TypeError(
        'The class Made has decorator entries that this version of class-transformer cannot read: use versions of ' +
          'the libraries released together.',
      ),
    );
  });

  it('come after those of the shared data on the class itself, as decorators applied above them', () => {
    class Reading {
      value: unknown;
    }
    const entriesOf = (name: string, cls: AnyClass, transformFn: (params: TransformFnParams) => unknown) =>
      [
        { kind: 'type', metadata: { propertyName: 'value', typeFunction: () => cls, options: {} } },
        { kind: 'expose', metadata: { propertyName: 'value', options: { name } } },
        { kind: 'transform', metadata: { propertyName: 'value', transformFn, options: {} } },
      ] as DecoratorEntry[];
    shareEntries(Reading, entriesOf('shared', String, append('shared')));
    setEntries(
      Reading,
      entriesOf('own', Number, ({ value }) => typeof value),
    );

    expect(plainToInstance(Reading, { shared: '1', own: '2' })).toEqual({ value: 'number>shared' });
  });

  it.each(places)('may give a class a discriminator, in %s', (_place, write) => {
    class Shape {}
    class Circle extends Shape {
      radius: number;
    }
    const options = { property: 'kind', subTypes: [{ name: 'circle', value: Circle }] };
    write(Shape, [{ kind: 'discriminator', metadata: { propertyName: undefined, options } }]);

    const shape = plainToInstance(Shape, { kind: 'circle', radius: 1 });

    expect(shape).toStrictEqual(Object.assign(new Circle(), { radius: 1 }));
    expect(instanceToPlain(shape)).toEqual({ kind: 'circle', radius: 1 });
  });
});

describe('the resolution of the metadata of a hierarchy', () => {
  class Base {}
  class Middle extends Base {}
  class Leaf extends Middle {}
  // A class with decorator metadata of its own but no entries: it must not read the entries of its parent as its own.
  class Empty extends Leaf {}
  // A class with no strategy of its own: it takes the one of Middle, its nearest ancestor that sets one.
  class Branch extends Middle {}

  beforeEach(() => {
    defaultMetadataStorage.clear();

    shareEntries(Base, [
      {
        kind: 'type',
        metadata: { propertyName: 'age', reflectedType: undefined, typeFunction: () => String, options: {} },
      },
      transformEntry('name', 'a'),
      transformEntry('age', 'c'),
      { kind: 'exclude', metadata: { propertyName: 'secret', options: {} } },
      { kind: 'exclude', metadata: { propertyName: undefined, options: {} } },
    ]);
    setEntries(Base, [
      { kind: 'expose', metadata: { propertyName: 'name', options: { name: 'full_name' } } },
      {
        kind: 'type',
        metadata: { propertyName: 'age', reflectedType: undefined, typeFunction: () => Number, options: {} },
      },
      transformEntry('age', 'b'),
    ]);

    shareEntries(Middle, [
      { kind: 'expose', metadata: { propertyName: 'name', options: { name: 'nom', toClassOnly: true } } },
    ]);
    setEntries(Middle, [
      transformEntry('name', 'd', { toPlainOnly: true }),
      { kind: 'exclude', metadata: { propertyName: 'age', options: { toPlainOnly: true } } },
      { kind: 'expose', metadata: { propertyName: undefined, options: {} } },
    ]);

    shareEntries(Leaf, [
      transformEntry('age', 'e', { toPlainOnly: true }),
      { kind: 'exclude', metadata: { propertyName: undefined, options: {} } },
    ]);
    setEntries(Leaf, [
      transformEntry('age', 'f', { toClassOnly: true }),
      transformEntry('name', 'g'),
      { kind: 'expose', metadata: { propertyName: 'secret', options: {} } },
      { kind: 'expose', metadata: { propertyName: undefined, options: {} } },
    ]);

    setEntries(Empty, undefined);
    setEntries(Branch, []);
  });

  const plain = { full_name: 'x', nom: 'n', age: '1', secret: 's', extra: 'y' };

  it('gives a class what its nearest ancestors say, and its own strategy or that of the nearest one that has it', () => {
    // Base: @Exclude() on the class, and the name exposed as full_name.
    expect(plainToInstance(Base, plain)).toEqual({ name: 'x>a' });
    // Middle: @Expose() on the class, and the name read as nom, in place of full_name, which is dropped.
    expect(plainToInstance(Middle, plain)).toEqual({ name: 'n>a', age: '1>b>c', extra: 'y' });
    expect(plainToInstance(Branch, plain)).toEqual({ name: 'n>a', age: '1>b>c', extra: 'y' });
    // Leaf: @Exclude() and @Expose() on the class, which give it no strategy. Its @Expose() on secret does not undo the
    // @Exclude() of Base.
    expect(plainToInstance(Leaf, plain)).toEqual({ name: 'n>a>g', age: '1>b>c>f', extra: 'y' });
    expect(plainToInstance(Empty, plain)).toEqual({ name: 'n>a>g', age: '1>b>c>f', extra: 'y' });
    expect(plainToInstance(Empty, plain, { strategy: 'excludeAll' })).toEqual({ name: 'n>a>g' });
    expect(plainToInstance(Branch, plain, { strategy: 'excludeAll' })).toEqual({
      name: 'n>a',
      age: '1>b>c',
      extra: 'y',
    });
  });

  it('applies the transforms of the ancestors first, and those of a class from top to bottom', () => {
    const properties = { name: 'x', age: 'y', secret: 's' };

    // Middle excludes age toward plain objects, and renames name toward the class only.
    expect(instanceToPlain(Object.assign(new Base(), properties))).toEqual({ full_name: 'x>a' });
    expect(instanceToPlain(Object.assign(new Middle(), properties))).toEqual({ full_name: 'x>a>d' });
    expect(instanceToPlain(Object.assign(new Leaf(), properties))).toEqual({ full_name: 'x>a>d>g' });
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
    copy.Type(() => Photo)(Album.prototype, 'photo');
    copy.Expose({ name: 'cover' })(Album.prototype, 'photo');

    const place = { path: ['cover'], conditional: false, transformed: false };
    expect(sharedData().entries.get(Album)).toHaveLength(2);
    expect(defaultMetadataStorage.findPlainPlace(Album, 'photo', TransformationType.PLAIN_TO_CLASS)).toEqual(place);
    expect(copy.defaultMetadataStorage.findPlainPlace(Album, 'photo', TransformationType.PLAIN_TO_CLASS)).toEqual(
      place,
    );
    expect(plainToInstance(Album, { cover: {} }).photo).toBeInstanceOf(Photo);
    expect(copy.plainToInstance(Album, { cover: {} }).photo).toBeInstanceOf(Photo);
  });

  it('see the metadata that the other adds or clears after they transformed a class', async () => {
    const copy = await loadCopy();
    class User {
      name: string;
    }
    expect(plainToInstance(User, { name: 'Umed' }).name).toBe('Umed');

    copy.Transform(append('copy'))(User.prototype, 'name');
    expect(plainToInstance(User, { name: 'Umed' }).name).toBe('Umed>copy');

    copy.defaultMetadataStorage.clear();
    expect(sharedData().entries.has(User)).toBe(false);
    expect(plainToInstance(User, { name: 'Umed' }).name).toBe('Umed');
  });

  it('use the data that another copy left, and add to it', async () => {
    class Photo {}
    class Album {
      photo: unknown;
      cover: unknown;
    }
    const typeFunction = (): typeof Photo => Photo;
    const typeOf = (propertyName: string): DecoratorEntry => ({
      kind: 'type',
      metadata: { propertyName, reflectedType: undefined, typeFunction, options: {} },
    });
    const older = { version: 2, revision: 7, entries: new WeakMap([[Album, [typeOf('photo')]]]) };

    await withGlobalValue(older, async () => {
      const copy = await loadCopy();
      expect(Reflect.get(globalThis, KEY)).toBe(older);
      expect(copy.plainToInstance(Album, { photo: {} }).photo).toBeInstanceOf(Photo);

      copy.Type(typeFunction)(Album.prototype, 'cover');
      expect(older.entries.get(Album)).toEqual([typeOf('photo'), typeOf('cover')]);
      expect(older.revision).toBe(8);
      expect(copy.plainToInstance(Album, { cover: {} }).cover).toBeInstanceOf(Photo);
    });
  });

  it('recognize the errors of each other, by their class and by the one that it extends', async () => {
    const copy = await loadCopy();
    class Shape {}
    copy.Discriminator({ property: 'kind', subTypes: [{ name: 'circle', value: class extends Shape {} }] })(Shape);
    class OwnError extends TransformationError {}
    const classes = [TransformationError, DiscriminatorError, MaxDepthExceededError, OwnError];
    const classesOf = (run: () => unknown): string[] => {
      try {
        run();
      } catch (error) {
        return classes.filter(cls => error instanceof cls).map(cls => cls.name);
      }
      return [];
    };

    expect(classesOf(() => copy.plainToInstance(Shape, 'circle' as unknown as object))).toEqual([
      'TransformationError',
    ]);
    expect(classesOf(() => copy.plainToInstance(Shape, {}))).toEqual(['TransformationError', 'DiscriminatorError']);
    expect(classesOf(() => copy.instanceToPlain([[]], { maxDepth: 1 }))).toEqual([
      'TransformationError',
      'MaxDepthExceededError',
    ]);
    expect(classesOf(() => copy.instanceToPlain({}, { maxDepth: 0 }))).toEqual([]);
    expect(new OwnError([], 'is wrong') instanceof copy.TransformationError).toBe(true);
    expect({ name: 'TransformationError' } instanceof copy.TransformationError).toBe(false);
  });

  it('recognize the errors of every release 2, by the name that it gives their classes', () => {
    const className = Symbol.for('@kken94/class-transformer.class-name.v2');
    const error: object = Object.create({ [className]: 'DiscriminatorError' }) as object;

    expect(error instanceof DiscriminatorError).toBe(true);
    expect(error instanceof MaxDepthExceededError).toBe(false);
  });

  it.each([
    ['an earlier version', { version: 1, revision: 0, entries: new WeakMap() }],
    ['a later version', { version: 3, revision: 0, entries: new WeakMap() }],
    ['data without entries', { version: 2, revision: 0 }],
    ['entries that are not a WeakMap', { version: 2, revision: 0, entries: new Map() }],
    ['a value that is not an object', 'storage'],
  ])('refuse to load over %s, and leave it in place', async (_name, value) => {
    await withGlobalValue(value, async () => {
      await expect(loadCopy()).rejects.toThrow(
        new TypeError(
          'The global object holds a value under Symbol(@kken94/class-transformer.metadata-storage.v2) that this copy ' +
            'of class-transformer cannot read: only copies of the library, and code that keeps the shape of its shared ' +
            'data, may write it.',
        ),
      );
      expect(Reflect.get(globalThis, KEY)).toBe(value);
    });
  });
});

// An @Exclude() of release 1.x that this version ignored would send the property that it leaves out.
describe('a class decorated with release 1.x', () => {
  class User {
    password = 'secret';
  }
  class Admin extends User {}

  /** The data of release 1.x, with a record of the class in one of its maps. */
  function release1Data(kind: string, cls: AnyClass): Record<string, unknown> {
    const maps = { types: new Map(), transforms: new Map(), exposes: new Map(), excludes: new Map() };
    const record = { target: cls, propertyName: 'password', options: {} };
    return { version: 1, revision: 1, ...maps, [kind]: new Map([[cls, new Map([['password', record]])]]) };
  }

  /** The error that names the class, and what to do. */
  const refusal = new TypeError(
    'User is decorated with class-transformer 1.x, which this version cannot read: use one version of ' +
      '@kken94/class-transformer.',
  );

  afterEach(() => {
    Reflect.deleteProperty(globalThis, RELEASE_1_KEY);
    Reflect.deleteProperty(User, METADATA);
    defaultMetadataStorage.clear();
  });

  it.each(['types', 'transforms', 'exposes', 'excludes'])('is refused when the map of the %s has it', kind => {
    Reflect.set(globalThis, RELEASE_1_KEY, release1Data(kind, User));

    expect(() => instanceToPlain(new User())).toThrow(refusal);
    expect(() => plainToInstance(User, {})).toThrow(refusal);
    expect(() => defaultMetadataStorage.getExposedMetadatas(User)).toThrow(refusal);
  });

  it('is refused when its decorator metadata holds entries of 1.x', () => {
    const metadata = { propertyName: 'password', options: {} };
    setEntries(User, [{ kind: 'exclude', metadata }], RELEASE_1_ENTRIES);

    expect(() => instanceToPlain(new User())).toThrow(refusal);
  });

  it('is refused as the parent of another class too, by its own name', () => {
    Reflect.set(globalThis, RELEASE_1_KEY, release1Data('excludes', User));
    expect(() => instanceToPlain(new Admin())).toThrow(refusal);
    Reflect.deleteProperty(globalThis, RELEASE_1_KEY);
    defaultMetadataStorage.clear();

    setEntries(User, [], RELEASE_1_ENTRIES);
    expect(() => instanceToPlain(new Admin())).toThrow(refusal);
  });

  it('refuses no other class, and never makes the data of 1.x', () => {
    expect(instanceToPlain(new User())).toEqual({ password: 'secret' });
    expect(Reflect.has(globalThis, RELEASE_1_KEY)).toBe(false);

    class Other {}
    Reflect.set(globalThis, RELEASE_1_KEY, release1Data('excludes', Other));
    defaultMetadataStorage.clear();
    expect(instanceToPlain(new User())).toEqual({ password: 'secret' });
  });

  it.each([
    ['a value that is not an object', 'storage'],
    ['an object without the maps', { version: 1 }],
  ])('is not looked for in %s', (_name, data) => {
    Reflect.set(globalThis, RELEASE_1_KEY, data);

    expect(instanceToPlain(new User())).toEqual({ password: 'secret' });
  });
});
