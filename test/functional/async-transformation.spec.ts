import { getEventListeners } from 'node:events';
import {
  ClassTransformer,
  Expose,
  instanceToInstance,
  instanceToInstanceAsync,
  instanceToPlain,
  instanceToPlainAsync,
  MaxDepthExceededError,
  plainToInstance,
  plainToInstanceAsync,
  Transform,
  TransformationError,
  type TransformFnParams,
  Type,
} from '../../src/index';

/** A promise of a value after some milliseconds. */
function after<T>(milliseconds: number, value: T): Promise<T> {
  return new Promise(resolve => setTimeout(() => resolve(value), milliseconds));
}

/** A promise that rejects with an error after some milliseconds. */
function failAfter(milliseconds: number, message: string): Promise<never> {
  return new Promise((_resolve, reject) => setTimeout(() => reject(new Error(message)), milliseconds));
}

/** Lets the timers and the promises of the test run. */
function pause(milliseconds = 20): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, milliseconds));
}

class Author {
  name: string;

  get initial(): string {
    return this.name.charAt(0);
  }
}

class Tag {
  label: string;
}

class Post {
  title: string;

  @Type(() => Author)
  author: Author;

  @Type(() => Author)
  reviewers: Author[];

  @Type(() => Tag, { collection: Set })
  tags: Set<Tag>;

  @Type(() => Author, { collection: Map })
  editors: Map<string, Author>;

  @Type(() => Author, { collection: Object })
  translators: Record<string, Author>;
}

/** A post whose properties hold promises, as a plain object or as an instance. */
function postWithPromises<T extends object>(make: (author: { name: string }) => T): Record<string, unknown> {
  return {
    title: 'Async',
    author: after(10, make({ name: 'Ada' })),
    reviewers: [after(15, make({ name: 'Bob' })), make({ name: 'Cy' })],
    tags: [after(10, Object.assign(new Tag(), { label: 'slow' })), Object.assign(new Tag(), { label: 'fast' })],
    editors: new Map<string, unknown>([
      ['first', after(15, make({ name: 'Eve' }))],
      ['second', make({ name: 'Fay' })],
    ]),
    translators: { fr: after(5, make({ name: 'Gil' })) },
  };
}

describe('async transformation', () => {
  describe('promises in the value', () => {
    it('plainToInstanceAsync waits for each promise and gives its value the type of its place', async () => {
      const post = await plainToInstanceAsync(
        Post,
        postWithPromises(author => author),
      );

      expect(post).toBeInstanceOf(Post);
      expect(post.author).toBeInstanceOf(Author);
      expect(post.author.initial).toBe('A');
      expect(post.reviewers.map(reviewer => reviewer.name)).toEqual(['Bob', 'Cy']);
      expect(post.reviewers[0]).toBeInstanceOf(Author);
      expect([...post.tags].map(tag => tag.label)).toEqual(['slow', 'fast']);
      expect([...post.editors.keys()]).toEqual(['first', 'second']);
      expect(post.editors.get('first')).toBeInstanceOf(Author);
      expect(post.translators.fr).toBeInstanceOf(Author);
    });

    it('instanceToPlainAsync waits for each promise and gives plain values', async () => {
      const post = Object.assign(
        new Post(),
        postWithPromises(author => Object.assign(new Author(), author)),
      );
      const plain = await instanceToPlainAsync(post);

      expect(plain).toEqual({
        title: 'Async',
        author: { name: 'Ada' },
        reviewers: [{ name: 'Bob' }, { name: 'Cy' }],
        tags: [{ label: 'slow' }, { label: 'fast' }],
        editors: { first: { name: 'Eve' }, second: { name: 'Fay' } },
        translators: { fr: { name: 'Gil' } },
      });
    });

    it('instanceToInstanceAsync waits for each promise and copies its value', async () => {
      const ada = Object.assign(new Author(), { name: 'Ada' });
      const post = Object.assign(new Post(), { title: 'Async', author: after(5, ada) });
      const copy = await instanceToInstanceAsync(post);

      expect(copy).toBeInstanceOf(Post);
      expect(copy.author).toBeInstanceOf(Author);
      expect(copy.author).not.toBe(ada);
      expect(copy.author).toEqual(ada);
    });

    it('waits for promises of promises and for promises in the values of promises', async () => {
      const plain = { author: after(5, Promise.resolve({ name: after(5, 'Ada') })) };
      const post = await plainToInstanceAsync(Post, plain);

      expect(post.author).toBeInstanceOf(Author);
      expect(post.author.name).toBe('Ada');
    });

    it('waits for the value given to it, and for the elements of an array given to it', async () => {
      const one = await plainToInstanceAsync(Author, after(5, { name: 'Ada' }));
      const many = await plainToInstanceAsync(Author, [after(10, { name: 'Bob' }), { name: 'Cy' }]);

      expect(one).toBeInstanceOf(Author);
      expect(many.map(author => author.name)).toEqual(['Bob', 'Cy']);
      expect(many[0]).toBeInstanceOf(Author);
    });

    it('keeps the order of the keys, whatever the order in which the promises resolve', async () => {
      class Bag {}
      const plain = { late: after(15, 'late'), now: 'now', soon: after(5, 'soon') };

      expect(Object.keys(await plainToInstanceAsync(Bag, plain))).toEqual(['late', 'now', 'soon']);
      expect(Object.keys(await instanceToPlainAsync(plain))).toEqual(['late', 'now', 'soon']);
    });

    it('writes the places of paths in the order of the properties, some in an object that a promise gives', async () => {
      class Order {
        details: unknown;

        @Expose({ path: ['customer', 'name'] })
        name: unknown;

        @Expose({ path: ['total', 'amount'] })
        amount: unknown;

        @Expose({ path: ['customer', 'id'] })
        id: unknown;

        @Expose({ path: ['details', 'note'] })
        note: unknown;
      }
      const values = { details: { gift: true }, name: 'Ada', amount: 5, id: 7, note: 'none' };
      const promises = { ...values, details: after(15, values.details), name: after(10, 'Ada'), amount: after(5, 5) };

      const plain = instanceToPlain(Object.assign(new Order(), values));

      expect(plain.details).toEqual({ gift: true, note: 'none' });
      expect(JSON.stringify(await instanceToPlainAsync(Object.assign(new Order(), promises)))).toBe(
        JSON.stringify(plain),
      );
    });

    it.each<[string, () => { first: unknown; second: unknown }, string]>([
      ['both', () => ({ first: after(10, 'first'), second: after(5, 'second') }), 'second'],
      ['the first', () => ({ first: after(5, 'first'), second: 'second' }), 'second'],
      ['the second', () => ({ first: 'first', second: after(5, 'second') }), 'second'],
      ['the second, of no value', () => ({ first: 'first', second: after(5, undefined) }), 'first'],
    ])('gives a name of two properties the last value, with a promise in %s', async (_name, make, value) => {
      class Pair {
        @Expose({ name: 'value' })
        first: unknown;

        @Expose({ name: 'value' })
        second: unknown;
      }
      const pair = Object.assign(new Pair(), make());

      expect(await instanceToPlainAsync(pair, { exposeUnsetFields: false })).toEqual({ value });
    });

    it('keeps the place of a key named like a member of Object.prototype, as the sync functions do', async () => {
      const keys = ['toString', 'now', 'constructor'];
      const plain = { toString: after(10, 'text'), now: 'now', constructor: after(5, 'made') };

      expect(Object.keys(instanceToPlain({ toString: 'text', now: 'now', constructor: 'made' }))).toEqual(keys);
      expect(Object.keys(await instanceToPlainAsync(plain))).toEqual(keys);
      expect(Object.keys(await instanceToInstanceAsync(plain))).toEqual(keys);
      expect(await instanceToPlainAsync(plain)).toEqual({ toString: 'text', now: 'now', constructor: 'made' });
    });

    it('keeps the place of a key of a Map named like one of its members', async () => {
      const map = new Map<string, unknown>([
        ['size', after(10, 'large')],
        ['get', after(5, undefined)],
        ['now', 'now'],
      ]);

      expect([...(await instanceToInstanceAsync(map, { exposeUnsetFields: false }))]).toEqual([
        ['size', 'large'],
        ['now', 'now'],
      ]);
    });

    it.each([
      ['an array', [1]],
      ['a Set', new Set([1])],
      ['a Map', new Map([['key', 1]])],
    ])('sets a property that holds %s in its place, as the sync functions do', async (_name, collection) => {
      class Pair {
        @Expose({ name: 'value' })
        first: unknown = collection;

        @Expose({ name: 'value' })
        second = 'last';
      }

      expect(instanceToPlain(new Pair())).toEqual({ value: 'last' });
      expect(await instanceToPlainAsync(new Pair())).toEqual({ value: 'last' });
    });

    it.each([
      ['an array', () => [1]],
      ['a promise', () => after(5, 1)],
    ])('calls the setters in the order of the properties, that of %s included', async (_name, makeItems) => {
      class Inbox {
        readonly received: string[] = [];

        set items(_value: unknown) {
          this.received.push('items');
        }

        @Transform(({ value }) => value)
        set owner(_value: unknown) {
          this.received.push('owner');
        }

        set color(_value: unknown) {
          this.received.push('color');
        }
      }

      const inbox = await plainToInstanceAsync(Inbox, { items: makeItems(), owner: 'Ada', color: 'red' });

      expect(inbox.received).toEqual(['items', 'owner', 'color']);
    });

    it('gives the setter of an instance the value of a promise only, once it resolves', async () => {
      class Account {
        readonly received: unknown[] = [];

        set email(value: unknown) {
          this.received.push(value);
        }
      }

      const account = await plainToInstanceAsync(Account, { email: after(5, 'ada@example.com') });

      expect(account.received).toEqual(['ada@example.com']);
    });

    it('leaves out a promise that resolves to undefined with exposeUnsetFields false', async () => {
      const value = { unset: after(5, undefined), direct: undefined, set: 1 };

      const kept = await instanceToPlainAsync(value);
      const left = await instanceToPlainAsync(value, { exposeUnsetFields: false });

      expect(Object.keys(kept)).toEqual(['unset', 'direct', 'set']);
      expect(kept.unset).toBeUndefined();
      expect(Object.keys(left)).toEqual(['set']);
    });

    it('drops a field of the new instance and a Map entry that resolve to undefined, with exposeUnsetFields false', async () => {
      const post = await plainToInstanceAsync(
        Post,
        { title: after(5, undefined), editors: { gone: after(5, undefined), kept: { name: 'Ada' } } },
        { exposeUnsetFields: false },
      );

      expect(Object.hasOwn(post, 'title')).toBe(false);
      expect([...post.editors.keys()]).toEqual(['kept']);
    });

    it('keeps the initial value of a property whose promise resolves to undefined', async () => {
      class Draft {
        status = 'new';
      }
      const draft = await plainToInstanceAsync(Draft, { status: after(5, undefined) });

      expect(draft.status).toBe('new');
    });

    it('applies the strict conversions to the values of promises', async () => {
      class Values {
        @Type(() => Number)
        count: number;

        @Type(() => String)
        text: string;

        @Type(() => Date)
        at: Date;
      }
      const values = await plainToInstanceAsync(Values, {
        count: after(5, '1e3'),
        text: after(5, 42),
        at: after(5, '2026-12-16T10:00:00Z'),
      });

      expect(values).toEqual(
        Object.assign(new Values(), { count: 1000, text: '42', at: new Date(Date.UTC(2026, 11, 16, 10)) }),
      );
    });
  });

  describe('discriminators and paths', () => {
    abstract class Shape {
      label: string | Promise<string>;
    }
    class Circle extends Shape {
      radius: number;
    }
    const discriminator = { property: 'kind', subTypes: [{ value: Circle, name: 'circle' }] };
    class Board {
      @Type(() => Shape, { discriminator })
      main: Shape;

      @Type(() => Shape, { discriminator })
      shapes: Shape[];

      @Expose({ path: ['meta', 'title'] })
      title: string | Promise<string>;
    }

    it('writes the name of the subtype once the properties of the value have resolved', async () => {
      const circle = (): Circle => Object.assign(new Circle(), { label: after(5, 'sun'), radius: 1 });
      const board = Object.assign(new Board(), { main: circle(), shapes: [circle()], title: after(5, 'Sky') });

      expect(await instanceToPlainAsync(board)).toEqual({
        main: { kind: 'circle', label: 'sun', radius: 1 },
        shapes: [{ kind: 'circle', label: 'sun', radius: 1 }],
        meta: { title: 'Sky' },
      });
    });

    it('writes the name of the subtype of a promise whose value a @Transform function receives', async () => {
      class Frame {
        @Type(() => Shape, { discriminator })
        @Transform(({ value }) => value, { toPlainOnly: true })
        main: Shape | Promise<Shape>;
      }
      const frame = Object.assign(new Frame(), { main: after(5, Object.assign(new Circle(), { radius: 2 })) });

      expect(await instanceToPlainAsync(frame)).toEqual({ main: { kind: 'circle', radius: 2 } });
    });

    it('reads a path whose value is a promise', async () => {
      const board = await plainToInstanceAsync(Board, { meta: { title: after(5, 'Sky') } });

      expect(board.title).toBe('Sky');
    });
  });

  describe('@Transform functions that return promises', () => {
    class Order {
      @Transform(async ({ value }) => after(5, `#${String(value)}`), { toClassOnly: true })
      @Transform(({ value }) => (typeof value === 'string' ? value.toUpperCase() : value), { toClassOnly: true })
      code: string;

      @Transform(async ({ value }) => after(5, (value as number) * 100), { toPlainOnly: true })
      cents: number;

      @Type(() => Author)
      @Transform(async ({ value }) => after(5, value), { toClassOnly: true })
      buyer: Author;
    }

    it('waits for them in plainToInstanceAsync, each function receiving what the one before resolved to', async () => {
      const order = await plainToInstanceAsync(Order, { code: 'ab', cents: 3, buyer: { name: 'Ada' } });

      expect(order.code).toBe('#AB');
      expect(order.cents).toBe(3);
      expect(order.buyer).toBeInstanceOf(Author);
    });

    it('waits for them in instanceToPlainAsync', async () => {
      const order = Object.assign(new Order(), { code: 'ab', cents: 3 });

      expect(await instanceToPlainAsync(order)).toEqual({ code: 'ab', cents: 300 });
    });

    it('gives each function the value of a promise held by the property', async () => {
      const received: unknown[] = [];
      class Item {
        @Transform(({ value }) => {
          received.push(value);
          return value;
        })
        name: string;
      }
      await plainToInstanceAsync(Item, { name: after(5, 'ada') });
      await instanceToPlainAsync(Object.assign(new Item(), { name: after(5, 'bob') }));

      expect(received).toEqual(['ada', 'bob']);
    });

    it('throws a TypeError in the sync functions, which cannot wait for them', () => {
      const message =
        '@Transform() of Order.code returned a promise: use plainToInstanceAsync, instanceToPlainAsync or ' +
        'instanceToInstanceAsync.';

      expect(() => plainToInstance(Order, { code: 'ab' })).toThrow(new TypeError(message));
      expect(() => instanceToPlain(Object.assign(new Order(), { cents: 3 }))).toThrow(
        '@Transform() of Order.cents returned a promise',
      );
    });

    it('lets a sync function give back the promise it received, as a lazy relation does', async () => {
      class Lazy {
        @Transform(({ value }) => value)
        author: Promise<Author>;
      }
      const lazy = plainToInstance(Lazy, { author: Promise.resolve({ name: 'Ada' }) });

      expect(lazy.author).toBeInstanceOf(Promise);
      await expect(lazy.author).resolves.toEqual({ name: 'Ada' });
    });
  });

  describe('failures', () => {
    // Jest fails a test in which a rejection goes unhandled, so the pauses below let the later rejections come while
    // the test still runs.
    it('rejects with the first rejection, and leaves no rejection unhandled', async () => {
      const plain = { title: failAfter(5, 'first'), author: failAfter(10, 'second'), reviewers: [failAfter(1, 'x')] };

      await expect(plainToInstanceAsync(Post, plain)).rejects.toThrow('x');
      await pause(30);
    });

    it('leaves no rejection unhandled when a @Transform function throws while a promise is pending', async () => {
      class Draft {
        title: unknown;

        @Transform(() => {
          throw new Error('sync failure');
        })
        body: unknown;
      }

      await expect(plainToInstanceAsync(Draft, { title: failAfter(5, 'late'), body: 'x' })).rejects.toThrow(
        'sync failure',
      );
      await pause(30);
    });

    it('rejects with an error that a @Transform function throws', async () => {
      class Broken {
        @Transform(() => {
          throw new Error('broken');
        })
        name: string;
      }

      await expect(plainToInstanceAsync(Broken, { name: 'x' })).rejects.toThrow('broken');
      await expect(plainToInstanceAsync(Broken, { name: after(5, 'x') })).rejects.toThrow('broken');
    });

    it.each<[string, () => { name: unknown; age: unknown }]>([
      ['after a value', () => ({ name: 'Ada', age: -1 })],
      ['after a promise', () => ({ name: after(5, 'Ada'), age: -1 })],
      ['that a promise gives', () => ({ name: 'Ada', age: Promise.resolve(-1) })],
    ])('rejects with the place of a value that a setter refuses, %s', async (_name, makeUser) => {
      class User {
        name: string;

        set age(value: number) {
          if (value < 0) throw new TransformationError('must not be negative');
        }
      }
      class Page {
        @Type(() => User)
        users: User[];
      }

      await expect(plainToInstanceAsync(Page, { users: [{}, makeUser()] })).rejects.toMatchObject({
        message: 'users[1].age must not be negative',
        path: ['users', 1, 'age'],
      });
    });

    it('rejects with MaxDepthExceededError past maxDepth, counting the levels inside promises', async () => {
      class Tree {
        @Type(() => Tree)
        child?: Tree;
      }
      const plain = { child: after(5, { child: { child: {} } }) };

      await expect(plainToInstanceAsync(Tree, plain, { maxDepth: 4 })).resolves.toBeInstanceOf(Tree);
      await expect(plainToInstanceAsync(Tree, plain, { maxDepth: 3 })).rejects.toThrow(MaxDepthExceededError);
    });

    it('rejects with the TransformationError of a value that cannot become an instance', async () => {
      await expect(plainToInstanceAsync(Author, after(5, 'Ada'))).rejects.toThrow(TransformationError);
    });

    it('leaves out a circular reference that a promise resolves to with enableCircularCheck', async () => {
      class Node {
        name: string;

        @Type(() => Node)
        next: Node | Promise<Node> | undefined;

        @Type(() => Node)
        links: (Node | Promise<Node>)[];

        @Type(() => Node, { collection: Object })
        byName: Record<string, Node | Promise<Node>>;
      }
      const node = Object.assign(new Node(), { name: 'a' });
      const other = Object.assign(new Node(), { name: 'b', links: [], byName: {} });
      Object.assign(node, {
        next: after(5, node),
        links: [after(5, node), other],
        byName: { self: after(5, node), b: other },
      });
      const options = { enableCircularCheck: true };
      const plainOther = { name: 'b', links: [], byName: {} };

      const plain = await instanceToPlainAsync(node, options);
      expect(Object.keys(plain)).toEqual(['name', 'links', 'byName']);
      expect(plain).toEqual({ name: 'a', links: [plainOther], byName: { b: plainOther } });
      const copy = await instanceToInstanceAsync(node, options);
      expect(copy.next).toBe(node);
      expect(copy.links[0]).toBe(node);
      expect(copy.byName.self).toBe(node);
      const sync = instanceToPlain(node, options);
      await expect(sync.next).resolves.toBeUndefined();
    });
  });

  describe('the signal option', () => {
    it('rejects before any work with a signal that has aborted', async () => {
      const transform = jest.fn(({ value }: TransformFnParams) => value);
      class Item {
        @Transform(transform)
        name: string;
      }
      const reason = new Error('stopped');

      await expect(plainToInstanceAsync(Item, { name: 'x' }, { signal: AbortSignal.abort(reason) })).rejects.toBe(
        reason,
      );
      expect(transform).not.toHaveBeenCalled();
    });

    it('rejects at once when the signal aborts during the work, and skips the work still to come', async () => {
      const controller = new AbortController();
      const seen: unknown[] = [];
      class Item {
        @Transform(({ value }) => {
          seen.push(value);
          return value;
        })
        name: string;
      }
      const result = plainToInstanceAsync(Item, { name: after(20, 'late') }, { signal: controller.signal });
      controller.abort(new Error('cancelled'));

      await expect(result).rejects.toThrow('cancelled');
      await pause(40);
      expect(seen).toEqual([]);
    });

    it('rejects with the TimeoutError of AbortSignal.timeout', async () => {
      const never = new Promise<never>(() => undefined);

      await expect(plainToInstanceAsync(Post, { title: never }, { signal: AbortSignal.timeout(5) })).rejects.toThrow(
        expect.objectContaining({ name: 'TimeoutError' }) as Error,
      );
    });

    it('gives the signal to the @Transform functions of the async transformations only', async () => {
      const signals: unknown[] = [];
      class Item {
        @Transform(({ value, signal }) => {
          signals.push(signal);
          return value;
        })
        name: string;
      }
      const { signal } = new AbortController();
      await plainToInstanceAsync(Item, { name: 'x' }, { signal });
      await instanceToInstanceAsync(Object.assign(new Item(), { name: 'x' }));
      plainToInstance(Item, { name: 'x' }, { signal } as object);

      expect(signals).toEqual([signal, undefined, undefined]);
    });

    it('rejects when the signal aborts during the sync part of the work', async () => {
      const controller = new AbortController();
      class Item {
        @Transform(({ value }) => {
          controller.abort(new Error('aborted early'));
          return value;
        })
        name: string;
      }

      await expect(plainToInstanceAsync(Item, { name: 'x' }, { signal: controller.signal })).rejects.toThrow(
        'aborted early',
      );
    });

    it('resolves as usual when the signal does not abort', async () => {
      const { signal } = new AbortController();

      await expect(plainToInstanceAsync(Author, { name: 'Ada' }, { signal })).resolves.toBeInstanceOf(Author);
    });
  });

  describe('promises in the sync functions', () => {
    it('keep promises as promises of the value transformed with the type of their place', async () => {
      const post = plainToInstance(Post, { author: Promise.resolve({ name: 'Ada' }) });

      expect(post.author).toBeInstanceOf(Promise);
      await expect(post.author).resolves.toBeInstanceOf(Author);
    });

    it('convert the value of a promise given to String, as for a value', async () => {
      class Values {
        @Type(() => String)
        text: string;
      }
      const values = plainToInstance(Values, { text: Promise.resolve(42) });

      await expect(values.text).resolves.toBe('42');
    });

    it('make a Map of the value of a promise held by a property of Maps', async () => {
      const post = plainToInstance(Post, { editors: Promise.resolve({ first: { name: 'Eve' } }) });
      const editors = await (post.editors as unknown as Promise<Map<string, Author>>);

      expect(editors).toBeInstanceOf(Map);
      expect(editors.get('first')).toBeInstanceOf(Author);
    });

    it('give the value of a promise the subtype that its discriminator names', async () => {
      abstract class Shape {}
      class Circle extends Shape {
        radius: number;
      }
      class Board {
        @Type(() => Shape, { discriminator: { property: 'kind', subTypes: [{ value: Circle, name: 'circle' }] } })
        main: Shape;
      }
      const board = plainToInstance(Board, { main: Promise.resolve({ kind: 'circle', radius: 1 }) });
      const plain = instanceToPlain(Object.assign(new Board(), { main: Promise.resolve(new Circle()) }));

      await expect(board.main).resolves.toBeInstanceOf(Circle);
      await expect(plain.main).resolves.toEqual({ kind: 'circle' });
    });

    it('keep the elements of arrays that are promises as promises', async () => {
      const post = plainToInstance(Post, { reviewers: [Promise.resolve({ name: 'Bob' })] });

      await expect(post.reviewers[0]).resolves.toBeInstanceOf(Author);
    });

    it('copy a promise held by an instance as a promise of the copy', async () => {
      const ada = Object.assign(new Author(), { name: 'Ada' });
      const copy = instanceToInstance(Object.assign(new Post(), { author: Promise.resolve(ada) }));

      await expect(copy.author).resolves.toEqual(ada);
      await expect(copy.author).resolves.not.toBe(ada);
    });
  });

  it('is offered by the methods of ClassTransformer', async () => {
    const transformer = new ClassTransformer();
    const author = await transformer.plainToInstanceAsync(Author, { name: after(5, 'Ada') });
    const authors = await transformer.plainToInstanceAsync(Author, [{ name: 'Bob' }]);
    const plain = await transformer.instanceToPlainAsync(author);
    const plains = await transformer.instanceToPlainAsync([author]);
    const copy = await transformer.instanceToInstanceAsync(author);
    const copies = await transformer.instanceToInstanceAsync([author]);

    expect(author).toBeInstanceOf(Author);
    expect(authors[0]).toBeInstanceOf(Author);
    expect(plain).toEqual({ name: 'Ada' });
    expect(plains).toEqual([{ name: 'Ada' }]);
    expect(copy).toBeInstanceOf(Author);
    expect(copies[0]).toBeInstanceOf(Author);
  });
});

// The query of a database library runs when somebody awaits it: a transformation that keeps one must not.
describe('a value with a then() that keepInstancesOf keeps', () => {
  const run = jest.fn();
  class Query {
    then(resolve: (rows: unknown[]) => void): void {
      run();
      resolve([]);
    }
  }
  const query = new Query();
  const options = { keepInstancesOf: [Query] };

  beforeEach(() => {
    run.mockClear();
  });

  it.each<[string, (value: { first: Promise<number>; query: Query }) => Promise<object>]>([
    ['instanceToPlainAsync', value => instanceToPlainAsync(value, options)],
    ['instanceToInstanceAsync', value => instanceToInstanceAsync(value, options)],
    ['plainToInstanceAsync', value => plainToInstanceAsync(class Page {}, value, options)],
  ])('stays as it is after a promise in %s, which does not await it', async (_name, transform) => {
    expect(Object.values(await transform({ first: after(5, 1), query }))).toStrictEqual([1, query]);
    expect(run).not.toHaveBeenCalled();
  });

  it('stays as it is in an array, a Set and a Map too', async () => {
    const list = [after(5, 1), query];
    const map = new Map<string, unknown>([
      ['first', after(5, 1)],
      ['query', query],
    ]);

    expect(await instanceToPlainAsync(list, options)).toStrictEqual([1, query]);
    expect([...(await instanceToInstanceAsync(new Set(list), options))]).toStrictEqual([1, query]);
    expect((await instanceToInstanceAsync(map, options)).get('query')).toBe(query);
    expect(run).not.toHaveBeenCalled();
  });
});

describe('the work of an async transformation', () => {
  it('leaves no listener on the signal once it is done', async () => {
    const { signal } = new AbortController();

    for (let count = 0; count < 3; count++) await plainToInstanceAsync(Author, { name: 'Ada' }, { signal });

    expect(getEventListeners(signal, 'abort')).toHaveLength(0);
  });

  it('stops when a function throws at once: the functions that wait for a promise never run', async () => {
    const run = jest.fn(({ value }: TransformFnParams) => value);
    class Post {
      @Transform(run)
      title: string;

      @Transform(() => {
        throw new Error('no');
      })
      text: string;
    }

    await expect(plainToInstanceAsync(Post, { title: Promise.resolve('Rome'), text: '' })).rejects.toThrow('no');
    await pause();

    expect(run).not.toHaveBeenCalled();
  });

  it('lets the functions ask a loader for their values in one batch', async () => {
    const batches: number[][] = [];
    let batch: number[] | undefined;
    /** Loads a name with those that are asked for before the queue of microtasks comes to its turn. */
    const load = (id: number): Promise<string> => {
      if (batch === undefined) {
        batch = [];
        batches.push(batch);
        queueMicrotask(() => {
          batch = undefined;
        });
      }
      batch.push(id);
      return Promise.resolve(`name ${id}`);
    };
    class Member {
      @Transform(({ value }: TransformFnParams<number>) => load(value))
      name: Promise<number> | string;
    }
    const members = [1, 2, 3].map(id => Object.assign(new Member(), { name: Promise.resolve(id) }));

    const plain = await instanceToPlainAsync(members);

    expect(plain).toEqual([{ name: 'name 1' }, { name: 'name 2' }, { name: 'name 3' }]);
    expect(batches).toEqual([[1, 2, 3]]);
  });

  it('stops when a promise rejects: the functions that wait for another one never run', async () => {
    const run = jest.fn(({ value }: TransformFnParams) => value);
    class Post {
      @Transform(run)
      title: string;

      text: string;
    }
    const plain = { title: after(10, 'Rome'), text: Promise.reject(new Error('no')) };

    await expect(plainToInstanceAsync(Post, plain)).rejects.toThrow('no');
    await pause();

    expect(run).not.toHaveBeenCalled();
  });

  it('copies the values that the promises of a Map given to it resolve to, as those of an array', async () => {
    class Plain {
      id = 1;
    }
    const plain = new Plain();

    const copy = await instanceToInstanceAsync(new Map([['a', Promise.resolve(plain)]]));
    const [first] = await instanceToInstanceAsync([Promise.resolve(plain)]);

    expect(copy.get('a')).toStrictEqual(plain);
    expect(copy.get('a')).not.toBe(plain);
    expect(first).not.toBe(plain);
  });
});

describe('a promise on the path of an @Expose', () => {
  class Order {
    @Expose({ path: ['meta', 'contact', 'email'] })
    @Transform(({ value }: TransformFnParams) => (typeof value === 'string' ? value.trim() : value))
    email = 'none';
  }

  it.each([
    [{ meta: Promise.resolve({ contact: { email: ' a@b.c ' } }) }, 'a@b.c'],
    [{ meta: { contact: Promise.resolve({ email: Promise.resolve(' a@b.c ') }) } }, 'a@b.c'],
    [{ meta: Promise.resolve({ contact: Promise.resolve({ email: 'a@b.c' }) }) }, 'a@b.c'],
    // What it resolves to may hold no such key, or be no plain object.
    [{ meta: Promise.resolve({}) }, 'none'],
    [{ meta: Promise.resolve('text') }, 'none'],
    [{ meta: Promise.resolve(Object.assign(new Author(), { contact: { email: 'a@b.c' } })) }, 'none'],
  ])('is awaited by plainToInstanceAsync', async (plain, email) => {
    expect(await plainToInstanceAsync(Order, plain)).toStrictEqual(Object.assign(new Order(), { email }));
  });

  it('is none for plainToInstance, which cannot wait', () => {
    const meta = Promise.resolve({ contact: { email: 'a@b.c' } });

    expect(plainToInstance(Order, { meta }).email).toBe('none');
  });
});
