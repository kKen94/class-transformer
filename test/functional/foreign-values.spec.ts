import { runInNewContext } from 'node:vm';
import {
  type ClassConstructor,
  type ClassTransformOptions,
  defaultMetadataStorage,
  Discriminator,
  Exclude,
  Expose,
  type ExposeOptions,
  instanceToInstance,
  instanceToInstanceAsync,
  instanceToPlain,
  instanceToPlainAsync,
  MaxDepthExceededError,
  plainToInstance,
  plainToInstanceAsync,
  snakeCaseNaming,
  Transform,
  Type,
} from '../../src/index';

// The values of other libraries, such as the ObjectId of a database driver, are of classes without decorators: this
// library does not know what their properties mean. The four classes below stand for them.

/** Keeps its state in a private field, as the ObjectId of bson does: a copy of its properties has none. */
class ObjectId {
  readonly #hex: string;

  constructor(hex = '0'.repeat(24)) {
    this.#hex = hex;
  }

  static isValid(text: string): boolean {
    return /^[0-9a-f]{24}$/.test(text);
  }

  toJSON(...args: unknown[]): string {
    return args.length === 0 ? this.#hex : 'called with arguments';
  }
}

/** Has a property of its own named constructor, and cannot be made without a value, as the Decimal of decimal.js. */
class Decimal {
  readonly text: string;

  constructor(text?: string) {
    if (text === undefined) throw new Error('Invalid argument: undefined');
    this.text = text;
    Object.assign(this, { constructor: Decimal });
  }

  toJSON(): string {
    return this.text;
  }
}

/** Has no toJSON, as the Long of bson. */
class Long {
  low: number;
  high = 0;

  constructor(low = 0) {
    this.low = low;
  }
}

/** Gives its items to for...of, as the collection of an object-relational mapper, whose toJSON gives plain objects. */
class Collection {
  readonly owner: object | undefined;
  readonly #items: readonly unknown[];

  constructor(items: readonly unknown[] = [], owner?: object) {
    this.owner = owner;
    this.#items = items;
  }

  *[Symbol.iterator](): Generator {
    yield* this.#items;
  }

  toJSON(): unknown {
    return this.#items.map(item => ({ ...(item as object) }));
  }
}

const hex = '65f0c0c0c0c0c0c0c0c0c0c0';

class Member {
  name: string;

  @Exclude()
  password: string;
}

/** As the document of Mongoose, which keeps its data in fields of its own, behind accessors of its prototype. */
class UserDocument {
  $__ = { activePaths: {} };
  _doc: Record<string, unknown> = { name: 'Ada', password: 'secret' };

  get name(): unknown {
    return this._doc.name;
  }

  get password(): unknown {
    return this._doc.password;
  }

  toJSON(): unknown {
    return { ...this._doc };
  }
}

const makeMember = (): Member => Object.assign(new Member(), { name: 'Ada', password: 'secret' });

type Transformation = (value: unknown, options?: ClassTransformOptions) => unknown;
type ToInstance = <T>(cls: ClassConstructor<T>, plain: object, options?: ClassTransformOptions) => T | Promise<T>;

const toPlain: [string, Transformation][] = [
  ['instanceToPlain', instanceToPlain],
  ['instanceToPlainAsync', instanceToPlainAsync],
];
const toInstance: [string, ToInstance][] = [
  ['plainToInstance', (cls, plain, options) => plainToInstance(cls, plain, options)],
  ['plainToInstanceAsync', (cls, plain, options) => plainToInstanceAsync(cls, plain, options)],
];
const toCopy: [string, Transformation][] = [
  ['instanceToInstance', instanceToInstance],
  ['instanceToInstanceAsync', instanceToInstanceAsync],
];
/** Runs a sync or an async transformation, whose error rejects the promise. */
const attempt = (run: () => unknown): Promise<unknown> => Promise.resolve().then(run);
/** The transformations of a value without a class: `plainToInstance` gets the class of an empty holder. */
const all: [string, (value: object, options?: ClassTransformOptions) => unknown][] = [
  ...toPlain,
  ...toCopy,
  ...toInstance.map(([name, run]): [string, (value: object, options?: ClassTransformOptions) => unknown] => [
    name,
    (value, options) => run(class Holder {}, value, options),
  ]),
];

it('a list of another library goes out as its toJSON says where the runtime has no Buffer, as in a browser', () => {
  const { Buffer: original } = globalThis;
  let browser: typeof import('../../src/index') | undefined;
  Reflect.deleteProperty(globalThis, 'Buffer');
  try {
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      browser = require('../../src/index') as typeof import('../../src/index');
    });
  } finally {
    globalThis.Buffer = original;
  }
  class Items {
    *[Symbol.iterator](): Generator<number> {
      yield 1;
    }

    toJSON(): string {
      return 'one item';
    }
  }

  expect(browser?.instanceToPlain({ items: new Items() })).toEqual({ items: 'one item' });
});

describe.each(toPlain)('%s and the values of other libraries', (_name, run) => {
  it('gives what their toJSON returns, called without arguments', async () => {
    class Order {
      id = new ObjectId(hex);
      total = new Decimal('1.50');
      ids = [new ObjectId(), new ObjectId(hex)];
      byName = new Map([['first', new ObjectId(hex)]]);
      others = new Set([new Decimal('2')]);
    }

    expect(await run(new Order())).toEqual({
      id: hex,
      total: '1.50',
      ids: ['0'.repeat(24), hex],
      byName: { first: hex },
      others: ['2'],
    });
  });

  it('gives what the toJSON of the value given returns, whatever its type', async () => {
    expect(await run(new ObjectId(hex))).toBe(hex);
    expect(await run([new ObjectId(hex), new Decimal('1')])).toEqual([hex, '1']);
  });

  it('transforms what toJSON returns, as a value without a type', async () => {
    class Report {
      toJSON(): unknown {
        return { author: makeMember(), at: new Date(0), id: new ObjectId(hex), parts: [makeMember()] };
      }
    }
    const { report } = (await run({ report: new Report() })) as { report: { at: Date } };

    expect(report).toEqual({ author: { name: 'Ada' }, at: new Date(0), id: hex, parts: [{ name: 'Ada' }] });
    expect(report.at).toBeInstanceOf(Date);
  });

  it('never calls the toJSON of a class with decorators, its own or inherited', async () => {
    const toJSON = (): string => 'toJSON';
    class ByProperty {
      id = 1;

      @Expose({ name: 'label' })
      name = 'a';

      toJSON = toJSON;
    }
    @Exclude()
    class ByClass {
      id = 1;

      toJSON(): string {
        return toJSON();
      }
    }
    class Inherited extends ByClass {
      @Type(() => Date)
      at = new Date(0);
    }

    expect(await run(new ByProperty())).toMatchObject({ id: 1, label: 'a' });
    expect(await run([new ByClass(), new Inherited()])).toEqual([{}, {}]);
  });

  it('lets the decorators of the class that @Type names choose what goes out of a value with a toJSON', async () => {
    @Exclude()
    class UserDto {
      @Expose()
      name: string;
    }
    class Plain {
      name: string;
    }
    /** As the document of an object-document mapper. */
    class UserDocument {
      name = 'Ada';
      passwordHash = 'hash';

      toJSON(): unknown {
        return { ...this, isJson: true };
      }
    }
    class Post {
      @Type(() => UserDto)
      author: unknown = new UserDocument();

      @Type(() => Plain)
      editor: unknown = new UserDocument();
    }

    // A class without decorators chooses nothing.
    expect(await run(new Post())).toEqual({
      author: { name: 'Ada' },
      editor: { name: 'Ada', passwordHash: 'hash', isJson: true },
    });
  });

  it('counts a class that the target maps speak of as one with decorators', async () => {
    class Item {
      member: unknown = makeMember();

      toJSON(): string {
        return 'toJSON';
      }
    }
    const item = new Item();

    expect(await run({ item })).toEqual({ item: 'toJSON' });
    expect(await run({ item }, { targetMaps: [{ target: Item, properties: { member: Member } }] })).toEqual({
      item: { member: { name: 'Ada' } },
    });
  });

  it('gives the items of a list of another library as the array that @Type describes', async () => {
    class Image extends Member {
      override name = 'Sea';
      url = 'a.jpg';
    }
    class Post {
      @Type(() => Member)
      authors = new Collection([makeMember()], this);

      @Type(() => Member, { discriminator: { property: 'kind', subTypes: [{ name: 'image', value: Image }] } })
      images = new Collection([new Image()], this);

      @Type(({ value }) => (value instanceof Image ? Image : Member))
      mixed = new Collection([makeMember(), new Image()], this);
    }

    expect(await run(new Post())).toEqual({
      authors: [{ name: 'Ada' }],
      images: [{ kind: 'image', name: 'Sea', url: 'a.jpg' }],
      mixed: [{ name: 'Ada' }, { name: 'Sea', url: 'a.jpg' }],
    });
  });

  it('gives the items of a list as those of an array where @Type names a class that converts values', async () => {
    class Post {
      @Type(() => Date)
      dates = new Collection([new Date(0)], this);

      @Type(() => Number)
      scores = new Collection([1, 2], this);

      @Type(({ value }) => (value instanceof Collection ? BigInt : Date))
      ids = new Collection([5n], this);
    }

    expect(await run(new Post())).toEqual({ dates: [new Date(0)], scores: [1, 2], ids: ['5'] });
  });

  it('writes all that a value holds for a class named that only exposes, and only that for one with @Exclude()', async () => {
    /** As the document of an object-document mapper, which keeps its data in a field of its own. */
    class UserDocument {
      _doc = { name: 'Ada', password: 'secret' };

      get name(): string {
        return this._doc.name;
      }
    }
    class LooseDto {
      @Expose()
      name: string;
    }
    @Exclude()
    class UserDto {
      @Expose()
      name: string;
    }
    class Post {
      @Type(() => LooseDto)
      loose: unknown = new UserDocument();

      @Type(() => UserDto)
      author: unknown = new UserDocument();
    }

    expect(await run(new Post())).toEqual({
      loose: { _doc: { name: 'Ada', password: 'secret' }, name: 'Ada' },
      author: { name: 'Ada' },
    });
  });

  describe('for a class named that only exposes, or only excludes, and a model with a toJSON', () => {
    class ExcludingDto {
      @Expose()
      name: string;

      @Exclude()
      password: string;
    }
    const write = (cls: ClassConstructor<object>, author: unknown, options?: ClassTransformOptions): unknown => {
      class Post {
        @Expose()
        @Type(() => cls)
        author = author;
      }
      return run(new Post(), options);
    };

    it('leaves out the own properties that its toJSON leaves out, and reads the exposed ones from the model', async () => {
      const received: unknown[] = [];
      class UserDto {
        @Exclude()
        password: string;

        @Expose({ name: 'label' })
        @Transform(({ value, obj }) => {
          received.push(obj);
          return `${String(value)}!`;
        })
        name: string;
      }
      const document = new UserDocument();

      expect(await write(UserDto, document)).toEqual({ author: { label: 'Ada!' } });
      expect(received).toEqual([document]);
      expect(received[0]).toBe(document);
    });

    it('writes the own properties that its toJSON has as it gives them, and reads the result once', async () => {
      const reads = jest.fn(() => 'Rome');
      class Model {
        id = 1;
        at = new Date(0);
        city = 'Oslo';
        password = 'secret';
        member = 'secret';
        token: string | undefined = 'token';
        secret = 'secret';

        toJSON(): unknown {
          // JSON has no undefined, nor what is not enumerable.
          const json = { id: 'hidden', at: 'text', password: '***', token: undefined, secret: this.secret };
          Object.defineProperty(json, 'secret', { enumerable: false });
          // What it gives is transformed, and what only it has is no property of the model.
          return Object.defineProperty(Object.assign(json, { member: makeMember(), extra: 1 }), 'city', {
            enumerable: true,
            get: reads,
          });
        }
      }
      class ModelDto {
        @Expose()
        id: number;
      }

      expect(await write(ModelDto, new Model())).toStrictEqual({
        author: { id: 1, at: 'text', city: 'Rome', password: '***', member: { name: 'Ada' } },
      });
      expect(reads).toHaveBeenCalledTimes(1);
    });

    it('takes a text, null or a promise for a result without properties', async () => {
      const results = [
        (): unknown => 'text',
        (): unknown => null,
        (): unknown => undefined,
        (): unknown => Promise.resolve({ _doc: 1 }),
        // Nobody else gets this promise: its rejection is no unhandled one.
        (): unknown => Promise.reject(new Error('unheard')),
        (): unknown => Object.assign(Promise.resolve(), { _doc: 1 }),
      ];
      for (const toJSON of results) {
        const document = Object.assign(new UserDocument(), { toJSON });
        expect(await write(ExcludingDto, document)).toEqual({ author: { name: 'Ada' } });
      }
    });

    it('calls its toJSON once, and only for an own property that no decorator exposes', async () => {
      @Exclude()
      class ClosedDto {
        @Expose()
        name: string;
      }
      const toJSON = jest.spyOn(UserDocument.prototype, 'toJSON');

      await write(ClosedDto, new UserDocument());
      await write(ExcludingDto, new UserDocument(), { strategy: 'excludeAll' });
      await write(ExcludingDto, new UserDocument(), { excludePrefixes: ['$', '_'] });
      expect(toJSON).not.toHaveBeenCalled();
      await write(ExcludingDto, new UserDocument());
      expect(toJSON).toHaveBeenCalledTimes(1);
      toJSON.mockRestore();
    });

    it('throws what its toJSON throws', async () => {
      const document = Object.assign(new UserDocument(), {
        toJSON: () => {
          throw new Error('no JSON');
        },
      });

      await expect(attempt(() => write(ExcludingDto, document))).rejects.toThrow('no JSON');
    });

    it('lets its toJSON call the transformation with the model itself, which then writes every property', async () => {
      class ModelDto {
        @Expose()
        id: number;
      }
      class Wrapper {
        @Type(() => ModelDto)
        model: object;
      }
      class Model {
        id = 1;
        size = 2;
        password = 'secret';

        toJSON(): unknown {
          const plain = instanceToPlain(Object.assign(new Wrapper(), { model: this }));
          expect(plain).toEqual({ model: { id: 1, size: 2, password: 'secret' } });
          return { size: 0 };
        }
      }

      expect(await write(ModelDto, new Model())).toEqual({ author: { id: 1, size: 0 } });
    });

    it('holds for the subtypes of a discriminator, and with ignoreDecorators', async () => {
      @Discriminator({ property: 'kind', subTypes: () => [{ name: 'user', value: UserDto }] })
      class PersonDto {}
      class UserDto extends PersonDto {
        @Expose()
        name: string;
      }
      const document = Object.assign(new UserDocument(), { kind: 'user' });

      expect(await write(PersonDto, document)).toEqual({ author: { kind: 'user', name: 'Ada' } });
      expect(await write(ExcludingDto, document, { ignoreDecorators: true })).toEqual({ author: {} });
      // The names that the decorators give are the declared ones here, whatever the toJSON of the model has.
      const options = { ignoreDecorators: true, excludeExtraneousValues: true };
      const locked = Object.assign(document, { toJSON: () => ({}) });
      expect(await write(ExcludingDto, locked, options)).toEqual({ author: { name: 'Ada', password: 'secret' } });
    });

    it('takes no name of a property that the toJSON leaves out for the one of another under a naming policy', async () => {
      const model = Object.assign(new UserDocument(), { user_id: 1, userId: 2, toJSON: () => ({}) });
      class IdDto {
        @Expose()
        userId: number;
      }

      expect(await write(IdDto, model, { namingPolicy: snakeCaseNaming })).toEqual({ author: { user_id: 2 } });
    });

    it('leaves out the own properties that its toJSON leaves out under a naming policy too', async () => {
      const model = Object.assign(new UserDocument(), { passwordHash: 'x', toJSON: () => ({ name: 'Ada' }) });
      class UserDto {
        @Expose()
        name: string;
      }

      expect(await write(UserDto, model, { namingPolicy: snakeCaseNaming })).toEqual({ author: { name: 'Ada' } });
    });

    it('leaves a plain object and an instance of a class with decorators as they are', async () => {
      class Decorated {
        @Expose()
        id = 1;
        size = 2;

        toJSON(): unknown {
          return {};
        }
      }

      expect(await write(ExcludingDto, new Decorated())).toMatchObject({ author: { id: 1, size: 2 } });
      expect(await write(ExcludingDto, { id: 1, toJSON: () => ({}) })).toMatchObject({ author: { id: 1 } });
    });
  });

  it('gives what the toJSON of a list returns without @Type, or when @Type names its class', async () => {
    class Post {
      tags = new Collection([{ id: 1 }], this);

      @Type(() => Collection)
      others = new Collection([{ id: 2 }], this);
    }

    expect(await run(new Post())).toEqual({ tags: [{ id: 1 }], others: [{ id: 2 }] });
  });

  it('takes only an object that gives its items for a list of another library', async () => {
    class Closed {
      [Symbol.iterator] = null;
      name = 'Ada';
    }
    class Post {
      @Type(() => Member)
      array: unknown = [makeMember()];

      @Type(() => Member)
      set: unknown = new Set([makeMember()]);

      @Type(() => Member)
      map: unknown = new Map([['a', makeMember()]]);

      @Type(() => Member)
      text: unknown = 'abc';

      @Type(() => Member)
      closed: unknown = new Closed();

      // As a library that copies the __proto__ key of the input makes.
      @Type(() => Member)
      inheriting: unknown = Object.assign(Object.create([1]) as object, { name: 'Ada' });
    }

    expect(await run(new Post())).toEqual({
      array: [{ name: 'Ada' }],
      set: [{ name: 'Ada' }],
      map: { a: { name: 'Ada' } },
      text: 'abc',
      closed: { name: 'Ada' },
      inheriting: { name: 'Ada' },
    });
  });

  it('gives the properties of a value whose toJSON returns the value itself', async () => {
    class Self {
      id = 1;
      member = makeMember();

      toJSON(): this {
        return this;
      }
    }

    expect(await run({ self: new Self() })).toEqual({ self: { id: 1, member: { name: 'Ada' } } });
  });

  it('calls the toJSON of what toJSON returns in turn', async () => {
    class Wrapper {
      toJSON(): unknown {
        return new ObjectId(hex);
      }
    }

    expect(await run({ id: new Wrapper() })).toEqual({ id: hex });
  });

  it('walks a value whose toJSON calls the transformation with the value itself', async () => {
    class Ticket {
      id = 1;
      member = makeMember();
      isFailing = false;

      toJSON(): unknown {
        if (this.isFailing) throw new Error('No JSON.');
        return { ...instanceToPlain(this), isJson: true };
      }
    }
    const ticket = new Ticket();
    const written = { id: 1, member: { name: 'Ada' }, isFailing: false, isJson: true };

    expect(JSON.parse(JSON.stringify(ticket))).toEqual(written);
    expect(await run(ticket)).toEqual(written);
    // Also after a toJSON that failed.
    ticket.isFailing = true;
    await expect(attempt(() => run(ticket))).rejects.toThrow('No JSON.');
    ticket.isFailing = false;
    expect(await run(ticket)).toEqual(written);
  });

  it('counts what toJSON returns as one level of maxDepth', async () => {
    class Wrapper {
      toJSON(): unknown {
        return {};
      }
    }
    class Endless {
      toJSON(): unknown {
        return new Endless();
      }
    }

    const wrapper = new Wrapper();

    // The array, the wrapper and the object that its toJSON returns.
    expect(await run([wrapper, wrapper], { maxDepth: 3, enableCircularCheck: true })).toEqual([{}, {}]);
    await expect(attempt(() => run([wrapper], { maxDepth: 2 }))).rejects.toThrow(MaxDepthExceededError);
    await expect(attempt(() => run(new Endless()))).rejects.toThrow(MaxDepthExceededError);
  });

  it('finds the circular references that go through a toJSON', async () => {
    class Child {
      parent: object;

      toJSON(): unknown {
        return { parent: this.parent, self: this, id: 1 };
      }
    }
    const parent = { child: new Child(), id: 2 };
    parent.child.parent = parent;

    expect(await run(parent, { enableCircularCheck: true })).toEqual({ child: { id: 1 }, id: 2 });
  });

  it('leaves out a value whose toJSON returns an object being transformed', async () => {
    class Link {
      to: unknown;

      toJSON(): unknown {
        return this.to;
      }
    }
    const link = (to: unknown): Link => Object.assign(new Link(), { to });
    const parent: Record<string, unknown> = { id: 1 };
    parent.up = link(parent);
    const list: unknown[] = ['a'];
    list.push(link(link(list)), 'b');
    const map = new Map<string, unknown>([['a', 1]]);
    map.set('up', link(map));
    const ring = link(undefined);
    ring.to = link(ring);
    const options = { enableCircularCheck: true };

    expect(await run(parent, options)).toStrictEqual({ id: 1 });
    expect(await run(list, options)).toStrictEqual(['a', 'b']);
    expect(await run({ list, map }, options)).toStrictEqual({ list: ['a', 'b'], map: { a: 1 } });
    // Nothing holds the value given: it has no plain value.
    expect(await run(ring, options)).toBeUndefined();
    await expect(attempt(() => run(ring))).rejects.toThrow(MaxDepthExceededError);
  });

  it('gives the own properties of a value without toJSON, each transformed, as JSON.stringify writes them', async () => {
    class Page {
      members = [makeMember()];
      at = new Date(0);
      #hidden = 'hidden';

      get hidden(): string {
        return this.#hidden;
      }
    }
    const values = {
      page: new Page(),
      long: new Long(5),
      error: new TypeError('internal'),
      file: new File(['a'], 'a.txt'),
      blob: new Blob(['a']),
      headers: new Headers({ authorization: 'secret' }),
    };

    expect(await run(values)).toEqual({
      page: { members: [{ name: 'Ada' }], at: new Date(0) },
      long: { low: 5, high: 0 },
      error: {},
      file: {},
      blob: {},
      headers: {},
    });
    expect(await run(values, { strategy: 'excludeAll' })).toMatchObject({ page: {}, long: {} });
    expect(await run(new Page(), { strategy: 'excludeAll' })).toEqual({});
  });

  it('gives what the toJSON of an array, a Set or a Map of another library returns, without a @Type', async () => {
    class Rows extends Array<unknown> {
      toJSON(): unknown {
        return { rows: this.length, first: this[0] };
      }
    }
    class Tags extends Set<unknown> {
      toJSON(): string {
        return [...this].join(' ');
      }
    }
    class Dictionary extends Map<string, unknown> {
      toJSON(): unknown {
        return [...this.keys()];
      }
    }
    @Expose()
    class OwnRows extends Rows {}
    class Holder {
      rows = Rows.from([makeMember()]);
      tags = new Tags(['a', 'b']);
      dictionary = new Dictionary([['a', 1]]);
      own = OwnRows.from([makeMember()]);

      @Type(() => Object)
      untyped = Rows.from([makeMember()]);

      @Type(() => Member)
      typedRows = Rows.from([makeMember()]);

      @Type(() => Member)
      typedTags = new Tags([makeMember()]);

      @Type(() => Member)
      typedDictionary = new Dictionary([['a', makeMember()]]);

      @Type(({ value }) => (value instanceof Member ? Member : Date))
      typedByValue = Rows.from([makeMember()]);

      @Type(() => Member, { discriminator: { property: 'kind', subTypes: [{ name: 'member', value: Member }] } })
      named = Rows.from([makeMember()]);
    }

    expect(await run(new Holder())).toEqual({
      rows: { rows: 1, first: { name: 'Ada' } },
      tags: 'a b',
      dictionary: ['a'],
      own: [{ name: 'Ada' }],
      untyped: { rows: 1, first: { name: 'Ada' } },
      typedRows: [{ name: 'Ada' }],
      typedTags: [{ name: 'Ada' }],
      typedDictionary: { a: { name: 'Ada' } },
      typedByValue: [{ name: 'Ada' }],
      named: [{ kind: 'member', name: 'Ada' }],
    });
    expect(await run(Rows.from([1]))).toEqual({ rows: 1, first: 1 });
  });

  it('never calls the toJSON of an array, a Set or a Map itself, which a polyfill may add', async () => {
    const toJSON = (): string => 'toJSON';
    const value = {
      array: Object.assign([makeMember()], { toJSON }),
      set: Object.assign(new Set([makeMember()]), { toJSON }),
      map: Object.assign(new Map([['a', makeMember()]]), { toJSON }),
    };

    expect(await run(value)).toEqual({ array: [{ name: 'Ada' }], set: [{ name: 'Ada' }], map: { a: { name: 'Ada' } } });
  });

  it('takes a toJSON that is no function, as the input of a client can hold, for a property like any other', async () => {
    class Settings {
      id = 1;
    }
    class Rows extends Array<unknown> {}
    const input = JSON.parse('{ "toJSON": "text" }') as object;

    expect(
      await run({ settings: Object.assign(new Settings(), input), rows: Object.assign(Rows.from([1]), input) }),
    ).toEqual({ settings: { id: 1, toJSON: 'text' }, rows: [1] });
  });

  it('gives the elements of an array of another library whose toJSON returns it, or calls the transformation', async () => {
    class Same extends Array<unknown> {
      toJSON(): this {
        return this;
      }
    }
    class Again extends Array<unknown> {
      toJSON(): unknown {
        return { rows: instanceToPlain(this) };
      }
    }

    expect(await run({ same: Same.from([makeMember()]), again: Again.from([makeMember()]) })).toEqual({
      same: [{ name: 'Ada' }],
      again: { rows: [{ name: 'Ada' }] },
    });
  });

  it('never calls the toJSON of a value that a discriminator names', async () => {
    class Circle {
      radius = 1;

      toJSON(): string {
        return 'toJSON';
      }
    }
    @Discriminator({ property: 'kind', subTypes: () => [{ name: 'square', value: Square }] })
    class Shape {}
    class Square extends Shape {
      side = 2;

      toJSON(): string {
        return 'toJSON';
      }
    }
    class Layers extends Collection {}
    class Drawing {
      @Type(() => Circle, { discriminator: { property: 'kind', subTypes: [{ name: 'circle', value: Circle }] } })
      main = new Circle();

      other = new Square();

      // Neither does it take the items of a list, when the discriminator names its class or one that it extends.
      @Type(() => Object, { discriminator: { property: 'kind', subTypes: [{ name: 'list', value: Collection }] } })
      lists = [new Collection([1]), new Layers([2])];
    }

    expect(await run(new Drawing())).toEqual({
      main: { kind: 'circle', radius: 1 },
      other: { kind: 'square', side: 2 },
      lists: [{ kind: 'list' }, { kind: 'list' }],
    });
  });

  it('leaves the built-in values that have a toJSON to their own rules', async () => {
    class Moment extends Date {
      override toJSON(): string {
        return 'toJSON';
      }
    }
    const moment = new Moment(0);
    const result = (await run({ moment, bytes: Buffer.from([1]), url: new URL('https://example.com/a') })) as {
      bytes: unknown;
    };

    expect(result).toEqual({ moment: new Date(0), bytes: Buffer.from([1]), url: new URL('https://example.com/a') });
    expect(result.bytes).toBeInstanceOf(Buffer);
  });

  it('calls the toJSON of an object that only inherits it, never that of a plain object, which is data', async () => {
    const toJSON = jest.fn(() => 'toJSON');
    const inheriting = Object.assign(Object.create({ toJSON }) as object, { id: 1 });

    expect(await run({ inheriting })).toEqual({ inheriting: 'toJSON' });
    toJSON.mockClear();

    // The result of a function that a plain object holds is a value like any other.
    expect(await run({ plain: { toJSON: 'text', id: 1 } })).toEqual({ plain: { toJSON: 'text', id: 1 } });
    expect(await run({ plain: { id: 1, nested: { toJSON } } })).toMatchObject({ plain: { id: 1, nested: {} } });
  });
});

describe('a toJSON that returns a promise', () => {
  class Lazy {
    toJSON(): Promise<unknown> {
      return Promise.resolve({ member: makeMember(), self: this });
    }
  }

  it('gives a promise of what it resolves to, transformed, in instanceToPlain', async () => {
    const { lazy } = instanceToPlain({ lazy: new Lazy() }, { enableCircularCheck: true });

    expect(lazy).toBeInstanceOf(Promise);
    expect(await lazy).toEqual({ member: { name: 'Ada' } });
  });

  it('is awaited in instanceToPlainAsync', async () => {
    const plain = await instanceToPlainAsync({ lazy: new Lazy() }, { enableCircularCheck: true });

    expect(plain).toEqual({ lazy: { member: { name: 'Ada' } } });
  });

  it('leaves the value out when the promise resolves to an object being transformed', async () => {
    class LazyLink {
      to: unknown;

      toJSON(): Promise<unknown> {
        return Promise.resolve(this.to);
      }
    }
    const link = (to: unknown): LazyLink => Object.assign(new LazyLink(), { to });
    const parent: Record<string, unknown> = { id: 1 };
    parent.up = link(parent);
    const ring = link(undefined);
    ring.to = link(ring);
    const options = { enableCircularCheck: true };

    // The promise that instanceToPlain gives has no place of its own to be left out of.
    const plain = instanceToPlain(parent, options);
    expect(plain.up).toBeInstanceOf(Promise);
    expect(await plain.up).toBeUndefined();
    expect(await instanceToPlainAsync(parent, options)).toStrictEqual({ id: 1 });
    expect(await instanceToPlainAsync(ring, options)).toBeUndefined();
  });
});

it('a toJSON that calls the transformation after an await is called again, while one that does so before is not', async () => {
  class Late {
    calls = 0;

    async toJSON(): Promise<unknown> {
      this.calls++;
      await Promise.resolve();
      return this.calls < 3 ? instanceToPlainAsync(this) : 'stopped';
    }
  }
  class Early {
    calls = 0;

    async toJSON(): Promise<unknown> {
      this.calls++;
      const plain = instanceToPlain(this);
      await Promise.resolve();
      return plain;
    }
  }

  expect(await instanceToPlainAsync(new Late())).toBe('stopped');
  expect(await instanceToPlainAsync(new Early())).toEqual({ calls: 1 });
});

describe.each(toInstance)('%s and the values of other libraries', (_name, run) => {
  describe('for a model with a toJSON and another class to make', () => {
    class UserDto {
      @Expose()
      name: string;

      @Exclude()
      password: string;
    }

    it('takes the own properties that no decorator exposes from its toJSON, and the exposed ones from the model', async () => {
      class Model extends UserDocument {
        id = 1;
        token = 'secret';
        hint = 'secret';
        at = 'secret';

        override toJSON(): unknown {
          return {
            id: 2,
            name: 'hidden',
            password: 'hidden',
            token: '***',
            hint: undefined,
            at: new Date(0).toISOString(),
            extra: 1,
          };
        }
      }
      class ModelDto extends UserDto {
        @Expose({ name: 'id' })
        key: number;

        @Type(() => Date)
        at: Date;

        hint = 'none';
      }
      class Post {
        @Type(() => ModelDto)
        author: ModelDto;
      }
      const expected = { key: 1, name: 'Ada', token: '***', at: new Date(0), hint: 'none' };

      const users: unknown = await run(ModelDto, [new Model()]);
      const post = await run(Post, { author: new Model() });

      expect(users).toEqual([expected]);
      expect(users).toEqual([expect.any(ModelDto)]);
      expect(post.author).toBeInstanceOf(ModelDto);
      expect(post.author).toEqual(expected);
    });

    it('leaves nothing for a later instanceToPlain to send of what its toJSON leaves out', async () => {
      class PlainDto {}

      const user = await run(UserDto, new UserDocument());

      expect(user).toEqual({ name: 'Ada' });
      expect(JSON.stringify(instanceToPlain(user))).toBe('{"name":"Ada"}');
      // A class without decorators exposes nothing, and gets the own properties by the same rule.
      expect(await run(PlainDto, new UserDocument())).toEqual({});
    });

    it('reads its toJSON by the names of plain objects', async () => {
      class IdDto {
        @Expose({ name: 'user_id' })
        id: number;

        @Type(() => String)
        authToken: string;
      }
      const model = Object.assign(new UserDocument(), {
        user_id: 1,
        auth_token: 'secret',
        toJSON: () => ({ user_id: 2, auth_token: '***' }),
      });

      expect(await run(IdDto, model, { namingPolicy: snakeCaseNaming })).toEqual({ id: 1, authToken: '***' });
    });

    it('calls its toJSON once, and only for an own property that no decorator exposes', async () => {
      const toJSON = jest.spyOn(UserDocument.prototype, 'toJSON');

      expect(await run(UserDto, new UserDocument(), { strategy: 'excludeAll' })).toEqual({ name: 'Ada' });
      expect(toJSON).not.toHaveBeenCalled();
      await run(UserDto, new UserDocument());
      expect(toJSON).toHaveBeenCalledTimes(1);
      toJSON.mockRestore();
    });

    it('never calls the toJSON of a plain object, of a class with decorators or of the class to make', async () => {
      class Decorated {
        @Expose()
        id = 1;
        size = 2;
        toJSON = toJSON;
      }
      class Model {
        id = 1;
        size = 2;
        toJSON = toJSON;
      }
      const toJSON = jest.fn(() => ({}));
      const data = { id: 1, size: 2, toJSON };

      for (const value of [data, Object.assign(Object.create(null) as object, data), new Decorated()]) {
        expect(await run(UserDto, value)).toMatchObject({ id: 1, size: 2 });
      }
      expect(await run(Model, new Model())).toMatchObject({ id: 1, size: 2 });
      expect(await run(UserDto, JSON.parse('{ "id": 1, "toJSON": "text" }') as object)).toEqual({
        id: 1,
        toJSON: 'text',
      });
      expect(toJSON).not.toHaveBeenCalled();
    });

    it('lets its toJSON make an instance from the model itself, which then gets every property', async () => {
      class Model {
        id = 1;
        password = 'secret';

        toJSON(): unknown {
          const user = plainToInstance(UserDto, this);
          expect(user).toEqual({ id: 1 });
          return { ...user, id: 2 };
        }
      }

      expect(await run(UserDto, new Model())).toEqual({ id: 2 });
    });
  });

  it('keeps them where no class is named, or their own, or one that they extend', async () => {
    class SpecialId extends ObjectId {}
    class Order {
      id: unknown;
      ids: unknown[];
      tags: Set<unknown>;
      byName: Map<string, unknown>;

      @Type(() => ObjectId)
      owner: unknown;

      @Type(() => Decimal)
      total: unknown;

      @Type(() => ObjectId, { collection: Object })
      record: Record<string, unknown>;

      @Type(() => Object)
      other: unknown;

      @Type(() => Object, { discriminator: { property: 'kind', subTypes: [{ name: 'id', value: ObjectId }] } })
      listed: unknown[];
    }
    const [id, special, total, long] = [new ObjectId(), new SpecialId(), new Decimal('1.50'), new Long()];
    const plain = {
      id,
      ids: [id, long],
      tags: new Set([total]),
      byName: new Map([['a', id]]),
      owner: special,
      total,
      record: { a: id },
      other: id,
      listed: [id, special],
    };

    const order = await run(Order, plain);

    expect(order.id).toBe(id);
    expect(order.ids[0]).toBe(id);
    expect(order.ids[1]).toBe(long);
    expect([...order.tags][0]).toBe(total);
    expect(order.byName.get('a')).toBe(id);
    expect(order.owner).toBe(special);
    expect(order.total).toBe(total);
    expect(order.record.a).toBe(id);
    expect(order.other).toBe(id);
    expect(order.listed[0]).toBe(id);
    expect(order.listed[1]).toBe(special);
  });

  it('converts the items of a list where @Type names a class that converts values', async () => {
    class Page {
      @Type(() => Number)
      scores: number[];

      @Type(() => Date)
      date: unknown;
    }
    const long = new Long();

    const page = await run(Page, { scores: new Collection(['1', '2']), date: long });

    expect(page.scores).toStrictEqual([1, 2]);
    expect(page.date).toBe(long);
  });

  it('converts them to another class that their place names, as entities into the classes of a response', async () => {
    class Entity {
      id = 1;
      name = 'Ada';
      passwordHash = 'hash';
    }
    @Exclude()
    class UserDto {
      @Expose()
      name: string;
    }
    class Page {
      @Type(() => UserDto)
      author: UserDto;

      @Type(() => UserDto)
      users: UserDto[];

      @Type(({ value }) => (value instanceof Entity ? UserDto : Collection))
      others: UserDto[];
    }

    const page = await run(Page, {
      author: new Entity(),
      users: new Collection([new Entity(), new Entity()]),
      others: [new Entity()],
    });

    const user = Object.assign(new UserDto(), { name: 'Ada' });
    expect(page.author).toStrictEqual(user);
    expect(page.users).toStrictEqual([user, user]);
    expect(page.others).toStrictEqual([user]);
  });

  it('always makes instances of the class given, for the value given and for the values of that class in it', async () => {
    class Node {
      name: string;
      child?: unknown;
      id?: unknown;
    }
    class SpecialNode extends Node {}
    const child = Object.assign(new Node(), { name: 'child' });
    const id = new ObjectId();
    const root = Object.assign(new Node(), { name: 'root', child, id });

    const copy = await run(Node, root);

    expect(copy).toStrictEqual(root);
    expect(copy).not.toBe(root);
    expect(copy.child).not.toBe(child);
    expect(copy.id).toBe(id);
    // An instance of another class gives its properties: one of a subclass, or a list, too.
    expect(await run(Node, new Long(1))).toStrictEqual(Object.assign(new Node(), { low: 1, high: 0 }));
    const special = Object.assign(new SpecialNode(), { name: 'special' });
    const node = Object.assign(new Node(), { name: 'special' });
    expect(await run(Node, special)).toStrictEqual(node);
    expect(await run(Node, [special])).toStrictEqual([node]);
    const list = Object.assign(new Collection([1], id), { toJSON: undefined });
    expect(await run(Node, list)).toMatchObject({ owner: id });
    // One with a toJSON, only those that this gives: the items here, and not the owner.
    expect(await run(Node, new Collection([1], id))).toStrictEqual(new Node());
  });

  it('leaves text as it is where the class of another library is named: a @Transform reads it', async () => {
    class Post {
      @Type(() => ObjectId)
      id: unknown;

      @Transform(({ value }) => (typeof value === 'string' && ObjectId.isValid(value) ? new ObjectId(value) : value), {
        toClassOnly: true,
      })
      author: unknown;
    }

    expect(await run(Post, { id: hex, author: hex })).toStrictEqual(
      Object.assign(new Post(), { id: hex, author: new ObjectId(hex) }),
    );
    expect(await run(Post, { author: 'wrong' })).toHaveProperty('author', 'wrong');
    expect(await run(Post, { author: { $ne: null } })).toHaveProperty('author', { $ne: null });
    // The @Type is not for input: it makes an instance, with an id of its own, of any object.
    expect(await run(Post, { id: {}, author: {} })).toStrictEqual(
      Object.assign(new Post(), { id: new ObjectId(), author: {} }),
    );
  });
});

describe.each<[string, (value: object) => unknown]>([
  ...toInstance.map(([name, run]): [string, (value: object) => unknown] => [
    name,
    value => run(class Holder {}, value),
  ]),
  ...toCopy,
])('%s and the lists of other libraries', (name, run) => {
  it('keeps a generator, which gives its items once and has no class', async () => {
    const items = (function* () {
      yield 1;
    })();

    expect(((await run({ items })) as { items: unknown }).items).toBe(items);
    expect([...items]).toEqual([1]);
  });

  it('transforms the elements of an array, a Set or a Map of theirs, whatever its toJSON', async () => {
    const toJSON = (): string => 'toJSON';
    class Rows extends Array<unknown> {
      toJSON = toJSON;
    }
    class Dictionary extends Map<string, unknown> {
      toJSON = toJSON;
    }
    const value = { rows: Rows.from([makeMember()]), dictionary: new Dictionary([['a', makeMember()]]) };
    const member = Object.assign(new Member(), { name: 'Ada' });

    const result = (await run(value)) as typeof value;

    expect([...result.rows]).toStrictEqual([member]);
    expect([...result.dictionary]).toStrictEqual([['a', member]]);
    // Without a class for them, plainToInstance makes an array and a Map.
    const isCopy = name.startsWith('instanceToInstance');
    expect(result.rows).toBeInstanceOf(isCopy ? Rows : Array);
    expect(result.dictionary).toBeInstanceOf(isCopy ? Dictionary : Map);
  });
});

describe.each(toCopy)('%s and the values of other libraries', (_name, run) => {
  it('keeps them where no class is named, without a call to createInstance', async () => {
    class Order {
      id = new ObjectId();
      total = new Decimal('1');
      file = new File(['a'], 'a.txt');
      ids = [new Long(1)];
      tags = new Set([new Long(2)]);
      byName = new Map([['a', new Long(3)]]);
    }
    const order = new Order();
    const createInstance = jest.fn((cls: ClassConstructor<object>) => new cls());

    const copy = (await run(order, { createInstance })) as Order;

    expect(copy).toBeInstanceOf(Order);
    expect(copy).not.toBe(order);
    expect(copy.id).toBe(order.id);
    expect(copy.total).toBe(order.total);
    expect(copy.file).toBe(order.file);
    expect(copy.ids).not.toBe(order.ids);
    expect(copy.ids[0]).toBe(order.ids[0]);
    expect([...copy.tags][0]).toBe([...order.tags][0]);
    expect(copy.byName.get('a')).toBe(order.byName.get('a'));
    // For the order itself only.
    expect(createInstance.mock.calls).toEqual([[Order, order]]);
  });

  it('copies the instances of the classes of the values given, however deep: a tree is copied whole', async () => {
    class Node {
      children: Node[] = [];
      leaf?: Leaf;
    }
    class Leaf {
      id = 1;
    }
    const root = new Node();
    root.children = [new Node()];
    root.leaf = new Leaf();

    const copy = (await run(root)) as Node;
    expect(copy).toEqual(root);
    expect(copy.children[0]).not.toBe(root.children[0]);
    expect(copy.leaf).toBe(root.leaf);

    for (const given of [[root, new Leaf()], new Set([root, [new Leaf()]]), new Map([['a', [root, new Leaf()]]])]) {
      const copies = (await run(given)) as typeof given;
      const [first] = [...copies.values()].flat() as [Node];
      expect(first).toEqual(root);
      expect(first).not.toBe(root);
      expect(first.leaf).not.toBe(root.leaf);
    }

    // A promise given is given as the value that it resolves to.
    const [given] = (await run([Promise.resolve(root)])) as [Node | Promise<Node>];
    const resolved = await given;
    expect(resolved).toEqual(root);
    expect(resolved).not.toBe(root);
    expect(resolved.children[0]).not.toBe(root.children[0]);
  });

  it('copies an instance of a class without decorators that @Type names, or that has any decorator', async () => {
    class Address {
      city = 'Rome';
    }
    class Decorated {
      @Expose()
      city = 'Rome';
    }
    class User {
      @Type(() => Address)
      home = new Address();

      decorated = new Decorated();
      kept = new Address();
    }
    const user = new User();

    const copy = (await run(user)) as User;

    expect(copy).toEqual(user);
    expect(copy.home).toBeInstanceOf(Address);
    expect(copy.home).not.toBe(user.home);
    expect(copy.decorated).toBeInstanceOf(Decorated);
    expect(copy.decorated).not.toBe(user.decorated);
    expect(copy.kept).toBe(user.kept);
  });

  it('keeps a value whose class @Type names when it has no own properties, or no instance without arguments', async () => {
    class Amount extends Decimal {}
    class Order {
      @Type(() => Headers)
      headers = new Headers({ accept: 'text/plain' });

      @Type(() => ObjectId)
      id = new ObjectId(hex);

      @Type(() => File)
      file = new File(['a'], 'a.txt');

      @Type(() => Decimal)
      total = new Decimal('1.50');

      @Type(() => Decimal)
      amounts = [new Amount('2')];

      @Type(() => Object, {
        discriminator: { property: 'kind', subTypes: [{ name: 'decimal', value: Decimal }] },
      })
      tax = new Decimal('0.30');
    }
    const order = new Order();

    const copy = (await run(order)) as Order;

    expect(copy).not.toBe(order);
    expect(copy.headers).toBe(order.headers);
    expect(copy.id).toBe(order.id);
    expect(copy.file).toBe(order.file);
    expect(copy.total).toBe(order.total);
    expect(copy.amounts).not.toBe(order.amounts);
    expect(copy.amounts[0]).toBe(order.amounts[0]);
    expect(copy.tax).toBe(order.tax);
  });

  it('makes the instances of a class that @Type names with createInstance, whose errors it throws', async () => {
    class Order {
      @Type(() => Decimal)
      total = new Decimal('1.50');

      @Type(() => ObjectId)
      id = new ObjectId(hex);
    }
    const order = new Order();
    const createInstance: ClassTransformOptions['createInstance'] = (cls, source) => {
      if (source instanceof Decimal) return new Decimal(source.text);
      return source instanceof ObjectId ? new ObjectId(source.toJSON()) : new cls();
    };

    const copy = (await run(order, { createInstance })) as Order;

    expect(copy.total).toEqual(order.total);
    expect(copy.total).not.toBe(order.total);
    expect(copy.id.toJSON()).toBe(hex);
    expect(copy.id).not.toBe(order.id);
    await expect(attempt(() => run(order, { createInstance: cls => new cls() }))).rejects.toThrow(
      'Invalid argument: undefined',
    );
    expect(((await run(order, { createInstance, keepInstancesOf: [Decimal] })) as Order).total).toBe(order.total);
  });

  it('keeps a value that it cannot make again also when it is given, or in the values given without a @Type', async () => {
    class Page {
      readonly items: unknown[];

      constructor(items?: unknown[]) {
        if (items === undefined) throw new Error('no items');
        this.items = items;
      }
    }
    class Tree {
      total = new Decimal('1');
      page = new Page([makeMember()]);
      child?: Tree;
    }
    const kept = [new Decimal('1.50'), new Headers({ accept: 'text/plain' }), new ObjectId(hex), new Page([1])];
    const tree = Object.assign(new Tree(), { child: new Tree() });

    for (const value of kept) expect(await run(value)).toBe(value);
    const copies = (await run([...kept, tree])) as unknown[];
    const copy = copies.pop() as Tree;

    copies.forEach((item, index) => expect(item).toBe(kept[index]));
    expect(copy).not.toBe(tree);
    expect(copy.child).not.toBe(tree.child);
    expect(copy.child?.total).toBe(tree.child.total);
    // It holds something to transform, but there is no other page to put it in.
    expect(copy.page).toBe(tree.page);
    // A value that is kept is no level of maxDepth, and it keeps the fields that hold undefined.
    const open = Object.assign(new Decimal('1'), { unset: undefined });
    expect(await run([open], { maxDepth: 1, exposeUnsetFields: false })).toEqual([open]);
    expect(Object.keys(open)).toContain('unset');
    const createInstance: ClassTransformOptions['createInstance'] = (cls, source) =>
      source instanceof Decimal ? new Decimal(source.text) : new cls();
    expect(await run(kept[0], { createInstance })).not.toBe(kept[0]);
    await expect(attempt(() => run(kept[3], { createInstance }))).rejects.toThrow('no items');
  });

  it('gives an instance of another class with decorators only the own properties that the toJSON of a model has', async () => {
    class UserDto {
      @Expose()
      name: string;

      @Exclude()
      password: string;
    }
    class Post {
      @Type(() => UserDto)
      author: unknown;

      @Type(() => UserDto)
      readers: unknown[];
    }
    class Model extends UserDocument {
      token = 'secret';
      hint = 'secret';

      override toJSON(): unknown {
        return { name: 'hidden', token: '***' };
      }
    }
    const post = Object.assign(new Post(), { author: new UserDocument(), readers: [new Model()] });

    const copy = (await run(post)) as Post;

    expect(copy.author).toBeInstanceOf(UserDto);
    expect(copy).toEqual({ author: { name: 'Ada' }, readers: [{ name: 'Ada', token: '***' }] });
    expect(JSON.stringify(instanceToPlain(copy))).not.toContain('secret');
  });

  it('throws what the constructor of a class with decorators throws', async () => {
    class Price {
      @Expose()
      amount: number;

      constructor(source: { amount: number }) {
        this.amount = source.amount;
      }
    }
    class Order {
      @Type(() => Price)
      price = new Price({ amount: 1 });
    }

    await expect(attempt(() => run(new Order()))).rejects.toThrow(TypeError);
  });

  it('keeps a list of another library, also when @Type names the class of its items', async () => {
    class Post {
      authors = new Collection([makeMember()], this);

      @Type(() => Member)
      editors = new Collection([makeMember()], this);

      @Type(() => Member, { discriminator: { property: 'kind', subTypes: [{ name: 'member', value: Member }] } })
      readers = new Collection([makeMember()], this);
    }
    const post = new Post();

    const copy = (await run(post)) as Post;

    expect(copy.authors).toBe(post.authors);
    expect(copy.editors).toBe(post.editors);
    expect(copy.readers).toBe(post.readers);
  });
});

// A value is kept with all that it holds, unless this library has something to do in it.
describe('a value of a class without decorators that holds instances of classes with decorators', () => {
  class Page {
    items: unknown = [makeMember()];
  }
  class Book {
    title = 'Notes';
    page = new Page();
    byName = new Map([['a', { pages: new Set([new Page()]) }]]);
  }
  const pageOf = (items: unknown): Page => Object.assign(new Page(), { items });
  const shared = new Page();
  /** The values of the password property, at any depth. */
  const passwordsIn = (value: unknown): unknown[] => {
    if (typeof value !== 'object' || value === null) return [];
    const items = value instanceof Map || value instanceof Set ? [...(value as Set<unknown>)] : [];
    const own = Object.entries(value).filter(([key, held]) => key === 'password' && held !== undefined);
    return [...own, ...[...items, ...Object.values(value)].flatMap(passwordsIn)];
  };

  it.each([
    ['in a plain object', () => ({ page: new Page() })],
    ['in an instance', () => new Book()],
    ['two levels deep', () => ({ library: { book: new Book() } })],
    ['in a record of records', () => pageOf({ a: { b: makeMember() } })],
    ['in a Map of Sets', () => pageOf(new Map([['a', new Set([makeMember()])]]))],
    ['in a plain object with a toJSON', () => pageOf({ toJSON: () => 'toJSON', members: [makeMember()] })],
    ['in an object that two values hold', () => [pageOf(shared), pageOf(shared)]],
    ['in an object that two values in it hold', () => pageOf([pageOf(shared), pageOf(shared)])],
  ])('is remade in every transformation, without what they exclude: %s', async (_place, make) => {
    for (const [, run] of all) {
      const value = make();
      // The class of what plainToInstance gets is that of its holder.
      const result = await run({ value });

      expect(passwordsIn(value)).not.toEqual([]);
      expect(passwordsIn(result)).toEqual([]);
      expect(JSON.stringify(instanceToPlain(result))).toContain('Ada');
    }
  });

  it('keeps its class in a copy, and so do the instances that it holds', () => {
    const book = new Book();
    const copy = instanceToInstance({ book }).book;

    expect(copy).toBeInstanceOf(Book);
    expect(copy.page).toBeInstanceOf(Page);
    expect((copy.page.items as unknown[])[0]).toStrictEqual(Object.assign(new Member(), { name: 'Ada' }));
  });

  it('is found in the own properties of a collection, a date or a URL, which the copy of one keeps', () => {
    class Pages extends Set<unknown> {
      first = makeMember();
    }
    class Dictionary extends Map<string, unknown> {
      first = makeMember();
    }
    class Moment extends Date {
      by = makeMember();
    }
    class Link extends URL {
      by = makeMember();
    }

    for (const items of [new Pages(), new Dictionary(), new Moment(0), new Link('https://example.com/a')]) {
      const copy = instanceToInstance({ page: pageOf(items) }).page;

      expect(copy.items).toBeInstanceOf(items.constructor);
      expect(copy.items).not.toBe(items);
      expect(passwordsIn(items)).not.toEqual([]);
      expect(passwordsIn(copy)).toEqual([]);
    }
  });

  it('is kept when only a value that every copy keeps with what it holds has them', () => {
    class Basket {
      member = makeMember();

      toJSON(): string {
        return 'toJSON';
      }
    }
    class Cursor {
      member = makeMember();

      *[Symbol.iterator](): Generator {
        yield this.member;
      }
    }
    const [basket, cursor] = [new Basket(), new Cursor()];
    const pattern = Object.assign(/a/, { member: makeMember() });
    const kept = { basket, cursor, baskets: pageOf([basket]), cursors: pageOf([cursor]), patterns: pageOf([pattern]) };

    const copy = instanceToInstance(kept);

    for (const key of Object.keys(kept) as (keyof typeof kept)[]) expect(copy[key]).toBe(kept[key]);
    const page = new Page();
    expect(instanceToInstance({ page }, { keepInstancesOf: [Member] }).page).toBe(page);
  });

  it('is remade when it holds a promise, whose value the transformations transform', async () => {
    const value = { page: Object.assign(new Page(), { items: Promise.resolve(makeMember()) }) };

    expect(passwordsIn(await instanceToInstance(value).page.items)).toEqual([]);
    expect(await instanceToInstanceAsync(value)).toStrictEqual({
      page: Object.assign(new Page(), { items: Object.assign(new Member(), { name: 'Ada' }) }),
    });
  });

  it('is found through circular references, and kept with them when it holds none', () => {
    class Ring {
      next: unknown;
      member?: Member;
    }
    const ring = new Ring();
    ring.next = { ring, others: [ring] };
    const inner = new Ring();
    inner.next = { inner, member: makeMember() };

    expect(instanceToInstance({ ring }).ring).toBe(ring);
    const copy = instanceToInstance({ inner }, { enableCircularCheck: true }).inner;
    expect(copy).not.toBe(inner);
    expect((copy.next as { member: Member }).member.password).toBeUndefined();
  });

  it('is read once to find them, however long the way to them is', () => {
    class Link {}
    let reads = 0;
    const holderOf = (next: unknown): object => {
      const get = (): unknown => {
        reads++;
        return next;
      };
      return Object.defineProperty(new Link(), 'next', { get, enumerable: true, configurable: true });
    };
    let first = holderOf(makeMember());
    for (let index = 1; index < 50; index++) first = holderOf(first);

    expect(passwordsIn(instanceToInstance({ first }))).toEqual([]);
    // Once by the search, and once by the copy.
    expect(reads).toBe(2 * 50);
  });

  it('is read once when two values hold it and nothing in it is transformed', () => {
    class Link {}
    let reads = 0;
    const get = (): number => reads++;
    const shared = Object.defineProperty(new Link(), 'value', { get, enumerable: true });
    const links = { first: Object.assign(new Link(), { shared }), second: Object.assign(new Link(), { shared }) };

    const copy = instanceToInstance(links);

    expect(copy.first).toBe(links.first);
    expect(copy.second).toBe(links.second);
    expect(reads).toBe(1);
  });

  it('is kept however deep it nests, since nothing in it is transformed', () => {
    class Link {
      next?: Link;
    }
    const first = new Link();
    let last = first;
    for (let index = 0; index < 100_000; index++) last = last.next = new Link();

    expect(instanceToInstance({ first }).first).toBe(first);
    last.next = Object.assign(new Link(), { member: makeMember() });
    expect(() => instanceToInstance({ first })).toThrow(MaxDepthExceededError);
  });
});

describe('the keepInstancesOf option', () => {
  class Timestamp {
    readonly seconds: number;

    constructor(seconds = 0) {
      this.seconds = seconds;
    }

    toJSON(): number {
      return this.seconds;
    }
  }
  class LocalTimestamp extends Timestamp {}

  it.each(all)('%s leaves the instances of its classes as they are, at every place', async (_name, run) => {
    const [at, local, member] = [new Timestamp(1), new LocalTimestamp(2), makeMember()];
    const bytes = Buffer.from([1]);
    const value = {
      at,
      local,
      member,
      bytes,
      list: [at, { at }],
      set: new Set([member]),
      map: new Map([['at', at]]),
      wrapped: { toJSON: 1, at },
    };

    const result = (await run(value, { keepInstancesOf: [Timestamp, Member, Uint8Array] })) as typeof value;

    expect(result.at).toBe(at);
    expect(result.local).toBe(local);
    expect(result.member).toBe(member);
    expect(result.bytes).toBe(bytes);
    expect(result.list[0]).toBe(at);
    expect((result.list[1] as { at: unknown }).at).toBe(at);
    // instanceToPlain makes an array of a Set, and a plain object of a Map.
    expect([...result.set][0]).toBe(member);
    expect(result.map instanceof Map ? result.map.get('at') : (result.map as { at: unknown }).at).toBe(at);
    expect(result.wrapped.at).toBe(at);
  });

  it.each([...toPlain, ...toCopy])('%s leaves the value given as it is', async (_name, run) => {
    const at = new Timestamp();

    expect(await run(at, { keepInstancesOf: [Timestamp] })).toBe(at);
    expect(((await run([at], { keepInstancesOf: [Timestamp] })) as unknown[])[0]).toBe(at);
  });

  it.each(toInstance)('%s leaves the value given as it is, also when it asks for its class', async (_name, run) => {
    const at = new Timestamp();

    expect(await run(Timestamp, at, { keepInstancesOf: [Timestamp] })).toBe(at);
    expect(await run(Member, at, { keepInstancesOf: [Timestamp] })).toBe(at);
  });

  it('comes before the @Type and the decorators, and after the @Transform functions', async () => {
    class Event {
      @Type(() => Member)
      typed: unknown = new Timestamp(1);

      @Type(() => Member, { discriminator: { property: 'kind', subTypes: [{ name: 'member', value: Member }] } })
      named: unknown = new Timestamp(2);

      @Type(() => Member, { collection: Map })
      map: unknown = new Timestamp(3);

      @Type(() => Member, { collection: Object })
      record: unknown = new Timestamp(4);

      @Transform(({ value }) => [value, new Timestamp(6)])
      changed: unknown = new Timestamp(5);
    }
    const event = new Event();
    const options = { keepInstancesOf: [Timestamp] };

    for (const result of [
      plainToInstance(Event, event, options),
      await plainToInstanceAsync(Event, event, options),
      instanceToInstance(event, options),
      await instanceToInstanceAsync(event, options),
      instanceToPlain(event, options),
      await instanceToPlainAsync(event, options),
    ]) {
      for (const name of ['typed', 'named', 'map', 'record'] as const) expect(result[name]).toBe(event[name]);
      expect(result.changed).toEqual([event.changed, new Timestamp(6)]);
      expect((result.changed as unknown[])[0]).toBe(event.changed);
      expect((result.changed as unknown[])[1]).toBeInstanceOf(Timestamp);
    }
  });

  it('leaves what a toJSON returns as it is too', () => {
    const at = new Timestamp();
    class Report {
      toJSON(): unknown {
        return { at };
      }
    }

    expect(instanceToPlain(new Report(), { keepInstancesOf: [Timestamp] }).at).toBe(at);
  });

  it('keeps promises too, which no async transformation then waits for', async () => {
    const value = Promise.resolve(makeMember());

    const plain = (await instanceToPlainAsync({ value }, { keepInstancesOf: [Promise] })) as { value: unknown };

    expect(plain.value).toBe(value);
    expect(instanceToPlain({ value }, { keepInstancesOf: [Promise] }).value).toBe(value);
  });
});

describe('plain objects', () => {
  const foreign = (json: string): unknown => runInNewContext(`(${json})`) as unknown;

  it.each(all)('%s transforms those of another realm as its own: as data, without a class', async (_name, run) => {
    const data = foreign('{ user: { id: 1, tags: [{ id: 2 }] } }') as { user: { tags: unknown[] } };

    const result = (await run({ data }, { strategy: 'exposeAll' })) as { data: typeof data };

    expect(result.data).toStrictEqual({ user: { id: 1, tags: [{ id: 2 }] } });
    expect(result.data.user).not.toBe(data.user);
    expect(result.data.user.tags[0]).not.toBe(data.user.tags[0]);
  });

  it.each(all)(
    '%s transforms as data an object that inherits from a plain one, or from an array',
    async (_name, run) => {
      for (const prototype of [{ inherited: 1 }, { constructor: 'text' }, [1]]) {
        const data = Object.assign(Object.create(prototype) as object, { id: 1, tags: [{ id: 2 }] });

        const result = (await run({ data })) as { data: typeof data };

        expect(result.data).toStrictEqual({ id: 1, tags: [{ id: 2 }] });
        expect(result.data.tags[0]).not.toBe(data.tags[0]);
      }
    },
  );

  // JSON can hold these keys, with any value but a function.
  it.each(all)('%s takes toJSON and constructor in the input for keys like any other', async (_name, run) => {
    const json =
      '{"a":{"toJSON":"x","constructor":{"name":"Decimal"},"then":1},"b":{"toJSON":{"toJSON":null}},' +
      '"c":{"__proto__":{"toJSON":1},"id":1}}';

    expect(await run(JSON.parse(json) as object)).toEqual({
      a: { toJSON: 'x', constructor: { name: 'Decimal' }, then: 1 },
      b: { toJSON: { toJSON: null } },
      c: { id: 1 },
    });
  });
});

// class-validator changes the objects that it validates: with the whitelist it removes their unknown properties. A
// class with its rules belongs to the application, whose instances must be new ones. This library reads where every
// copy of class-validator 2.x keeps them.
describe('a class with rules of class-validator and without decorators of this library', () => {
  const VALIDATIONS = Symbol.for('@kken94/class-validator.metadata-storage.v2');
  const ENTRIES = Symbol.for('@kken94/class-validator.decorator-entries.v2');
  // The library defines Symbol.metadata where the runtime lacks it.
  const METADATA = Reflect.get(Symbol, 'metadata') as symbol;

  /** Gives a class rules as a decorator of class-validator does with experimentalDecorators. */
  const addShared = (cls: ClassConstructor<object>, propertyName = 'permissions', data: object = {}): void => {
    Reflect.set(globalThis, VALIDATIONS, { version: 2, validations: new Map([[cls, [{ propertyName }]]]), ...data });
  };
  /** Gives a class rules as a standard decorator of class-validator does. */
  const addToClass = (cls: ClassConstructor<object>, propertyName = 'permissions'): void => {
    Object.defineProperty(cls, METADATA, { value: { [ENTRIES]: [{ propertyName }] }, configurable: true });
  };

  afterEach(() => {
    Reflect.deleteProperty(globalThis, VALIDATIONS);
  });

  const makeClasses = () => {
    class User {
      permissions = ['all'];

      toJSON(): string {
        return 'toJSON';
      }
    }
    class Admin extends User {}
    class Session {
      user?: User;
    }
    return { User, Admin, Session };
  };

  it.each([
    ['on the global object', addShared],
    ['on the class', addToClass],
  ])('is remade in every transformation, and its toJSON never called: rules %s', async (_place, addRules) => {
    const { User, Admin, Session } = makeClasses();
    addRules(User);

    for (const user of [new User(), new Admin()]) {
      for (const result of [
        plainToInstance(Session, { user }),
        await plainToInstanceAsync(Session, { user }),
        instanceToInstance({ user }),
        await instanceToInstanceAsync({ user }),
      ]) {
        expect(result.user).toBeInstanceOf(user.constructor);
        expect(result.user).toEqual(user);
        expect(result.user).not.toBe(user);
        expect(result.user?.permissions).not.toBe(user.permissions);
      }
      expect(instanceToPlain({ user })).toMatchObject({ user: { permissions: ['all'] } });
      expect(await instanceToPlainAsync({ user })).toMatchObject({ user: { permissions: ['all'] } });
    }
  });

  it.each<[string, (cls: ClassConstructor<object>) => void]>([
    [
      'the data of another version',
      cls => {
        addShared(cls, 'permissions', { version: 3 });
      },
    ],
    [
      'data without a Map of rules',
      cls => {
        addShared(cls, 'permissions', { validations: { has: () => true, get: () => [] } });
      },
    ],
    [
      'a value that is no object',
      () => {
        Reflect.set(globalThis, VALIDATIONS, 'text');
      },
    ],
    [
      'the rules of another class',
      () => {
        addShared(class Other {});
      },
    ],
  ])('takes %s for no rules', (_name, write) => {
    const { User } = makeClasses();
    write(User);
    const user = new User();

    expect(instanceToInstance({ user }).user).toBe(user);
    expect(instanceToPlain({ user })).toEqual({ user: 'toJSON' });
  });

  // The names of the properties that the rules check, which a field without a value may not show on an instance.
  it.each([
    ['on the global object', addShared],
    ['on the class', addToClass],
  ])('has the properties that the rules name, whatever else names their keys: rules %s', (_place, addRules) => {
    const makeClass = (options: ExposeOptions, excluded = false): ClassConstructor<Record<string, unknown>> => {
      // Its fields leave no trace on the instances, as without useDefineForClassFields.
      class Item {}
      Expose(options)(Item.prototype, 'a');
      if (excluded) Exclude()(Item.prototype, 'a');
      addRules(Item, 'b');
      return Item as ClassConstructor<Record<string, unknown>>;
    };

    for (const [make, options] of [
      [() => makeClass({ name: 'b' }, true), {}],
      [() => makeClass({ name: 'b', groups: ['admin'] }), {}],
      [() => makeClass({ name: 'b', until: 2 }), { version: 3 }],
      [() => makeClass({ path: ['b', 'x'] }), {}],
      [() => makeClass({ name: 'b' }), { direction: 'output' }],
    ] as const) {
      const cls = make();
      expect(defaultMetadataStorage.findPlainPlace(cls, 'b', 0, options)?.path).toEqual(['b']);
      expect(plainToInstance(cls, { b: 1 }, options).b).toBe(1);
      class Sub extends cls {}
      expect(plainToInstance(Sub, { b: 1 }, options).b).toBe(1);
    }
    // The name of an @Expose in use fills only the property that has it, in the input.
    expect(plainToInstance(makeClass({ name: 'b' }), { b: 1 })).toEqual({ a: 1 });
  });
});
