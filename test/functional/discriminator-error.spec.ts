import {
  type ClassConstructor,
  type ClassTransformOptions,
  Discriminator,
  type DiscriminatorDescriptor,
  DiscriminatorError,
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
  TransformationError,
  Type,
} from '../../src/index';

class Shape {
  label: string;
}

class Circle extends Shape {
  radius: number;
}

class Square extends Shape {
  side: number;
}

const discriminator: DiscriminatorDescriptor = {
  property: 'kind',
  subTypes: [
    { name: 'circle', value: Circle },
    { name: 1, value: Square },
  ],
};

type ToInstance = <T>(cls: ClassConstructor<T>, plain: object, options?: ClassTransformOptions) => Promise<T | T[]>;

// The error of a sync transformation rejects the promise too, for one set of tests to check both.
const transformations: [string, ToInstance][] = [
  ['plainToInstance', (cls, plain, options) => Promise.resolve().then(() => plainToInstance(cls, plain, options))],
  ['plainToInstanceAsync', (cls, plain, options) => plainToInstanceAsync(cls, plain, options)],
];

/** The `DiscriminatorError` of a transformation, which fails without one. */
async function errorOf(result: Promise<unknown>): Promise<DiscriminatorError> {
  const error: unknown = await result.then(
    () => undefined,
    (reason: unknown) => reason,
  );
  if (error instanceof DiscriminatorError) return error;
  throw new Error('The transformation has thrown no DiscriminatorError.', { cause: error });
}

describe.each(transformations)('%s and a value that names no subtype', (_name, run) => {
  class Drawing {
    @Type(() => Shape, { discriminator })
    main: Shape;

    @Type(() => Shape, { discriminator })
    shapes: Shape[];

    @Type(() => Shape, { discriminator, collection: Map })
    byName: Map<string, Shape>;

    @Type(() => Shape, { discriminator, collection: Object })
    record: Record<string, Shape>;
  }

  it.each([
    ['is missing', {}],
    ['is null', { kind: null }],
    ['is unknown', { kind: 'hexagon' }],
    ['has the type of another one', { kind: '1' }],
    ['is an object', { kind: { toString: 'circle' } }],
    ['is a list with a name', { kind: ['circle'] }],
    ['is __proto__', { kind: '__proto__' }],
    ['is constructor', { kind: 'constructor' }],
    ['is an own key named __proto__', JSON.parse('{"__proto__":{"kind":"circle"}}') as object],
  ])('throws when the name %s', async (_case, main) => {
    const error = await errorOf(run(Drawing, { main }));

    expect(error).toBeInstanceOf(TransformationError);
    expect(error.name).toBe('DiscriminatorError');
    expect(error.message).toBe('main.kind must be one of the following values: circle, 1');
    expect(error.path).toEqual(['main', 'kind']);
    expect(error.names).toEqual(['circle', 1]);
    expect(error).not.toHaveProperty('cause');
  });

  it('gives the class of a name of the right type', async () => {
    const drawing = await run(Drawing, { main: { kind: 1, side: 2 }, shapes: [{ kind: 'circle', radius: 3 }] });

    expect(drawing).toStrictEqual(
      Object.assign(new Drawing(), {
        main: Object.assign(new Square(), { side: 2 }),
        shapes: [Object.assign(new Circle(), { radius: 3 })],
      }),
    );
  });

  it('leaves what is no object as it is, for the validation to reject', async () => {
    for (const value of [null, undefined, 'circle', '', 0, 1, true, 12n]) {
      const drawing = await run(Drawing, { main: value, shapes: [value], record: { a: value } });

      expect(drawing).toEqual({ main: value, shapes: [value], record: { a: value } });
    }
  });

  it('takes an empty list, Map and record', async () => {
    const drawing = await run(Drawing, { main: [], shapes: [], byName: {}, record: {} });

    expect(drawing).toEqual({ main: [], shapes: [], byName: new Map(), record: {} });
  });

  it('stops at the first wrong value', async () => {
    const plain = { shapes: [{ kind: 'circle' }, { kind: 'a' }, { kind: 'b' }], record: { a: { kind: 'c' } } };

    expect((await errorOf(run(Drawing, plain))).path).toEqual(['shapes', 1, 'kind']);
  });

  it('gives the keys that lead to the name in every collection', async () => {
    const wrong = { kind: 'hexagon' };
    const holes: unknown[] = [];
    holes[2] = wrong;
    const cases: [object, (string | number)[], string][] = [
      [{ shapes: [{ kind: 'circle' }, wrong] }, ['shapes', 1, 'kind'], 'shapes[1].kind'],
      [{ shapes: holes }, ['shapes', 2, 'kind'], 'shapes[2].kind'],
      [{ shapes: new Set([null, { kind: 'circle' }, wrong]) }, ['shapes', 2, 'kind'], 'shapes[2].kind'],
      [{ shapes: [[], [null, wrong]] }, ['shapes', 1, 1, 'kind'], 'shapes[1][1].kind'],
      [{ byName: new Map([['a b', wrong]]) }, ['byName', 'a b', 'kind'], 'byName["a b"].kind'],
      [{ byName: new Map([[7, wrong]]) }, ['byName', 7, 'kind'], 'byName[7].kind'],
      [{ byName: new Map([[true, wrong]]) }, ['byName', 'true', 'kind'], 'byName.true.kind'],
      [{ byName: new Map([[['a', 'b'], wrong]]) }, ['byName', 'a,b', 'kind'], 'byName["a,b"].kind'],
      [{ record: { a: null, 7: wrong } }, ['record', '7', 'kind'], 'record["7"].kind'],
    ];

    for (const [plain, path, place] of cases) {
      const error = await errorOf(run(Drawing, plain));
      expect(error.path).toEqual(path);
      expect(error.message).toBe(`${place} must be one of the following values: circle, 1`);
    }
  });

  it('gives the keys that the client sent, not the names of the properties', async () => {
    class Page {
      @Expose({ name: 'main_shape' })
      @Type(() => Shape, { discriminator })
      main: Shape;

      @Type(() => Shape, { discriminator })
      otherShape: Shape;

      @Expose({ path: ['data', 'attributes', 'shape'] })
      @Type(() => Shape, { discriminator })
      deep: Shape[];
    }
    class Book {
      @Type(() => Page)
      allPages: Page[];
    }
    const options = { namingPolicy: snakeCaseNaming };
    const pathOf = async (page: object) => (await errorOf(run(Book, { all_pages: [page] }, options))).path;

    expect(await pathOf({ main_shape: {} })).toEqual(['all_pages', 0, 'main_shape', 'kind']);
    expect(await pathOf({ other_shape: {} })).toEqual(['all_pages', 0, 'other_shape', 'kind']);
    expect(await pathOf({ data: { attributes: { shape: [{}] } } })).toEqual([
      'all_pages',
      0,
      'data',
      'attributes',
      'shape',
      0,
      'kind',
    ]);
  });

  it('gives the name alone for the value given, with its position in a list', async () => {
    @Discriminator({ property: 'type', subTypes: () => [{ name: 'dog', value: Dog }] })
    class Animal {}
    class Dog extends Animal {}

    expect(await errorOf(run(Animal, {}))).toMatchObject({
      path: ['type'],
      message: 'type must be one of the following values: dog',
    });
    expect(await errorOf(run(Animal, [{ type: 'dog' }, {}]))).toMatchObject({
      path: [1, 'type'],
      message: '[1].type must be one of the following values: dog',
    });
  });

  it('gives each name accepted there once, in the order of the list', async () => {
    class Holder {
      @Type(() => Shape, {
        discriminator: {
          property: 'kind',
          subTypes: [
            { name: 'square', value: Square },
            { name: 'circle', value: Circle },
            { name: 'round', value: Circle },
            { name: 'square', value: Circle },
          ],
        },
      })
      shape: Shape;
    }

    expect((await errorOf(run(Holder, { shape: {} }))).names).toEqual(['square', 'circle', 'round']);
  });

  it('does not check a property that it does not transform', async () => {
    class Post {
      @Exclude()
      @Type(() => Shape, { discriminator })
      hidden: Shape;

      @Expose({ groups: ['admin'] })
      @Type(() => Shape, { discriminator })
      admin: Shape;

      @Exclude({ toPlainOnly: true })
      @Type(() => Shape, { discriminator })
      shown: Shape;
    }

    expect(await run(Post, { hidden: {}, admin: { kind: 'x' } })).toEqual(new Post());
    expect((await errorOf(run(Post, { hidden: {}, admin: {} }, { groups: ['admin'] }))).path).toEqual([
      'admin',
      'kind',
    ]);
    expect((await errorOf(run(Post, { shown: {} }))).path).toEqual(['shown', 'kind']);
  });

  describe('gives the class that fallback names', () => {
    class Unknown extends Shape {
      kind: unknown;
    }

    it('to a value whose name is missing or unknown', async () => {
      class Holder {
        @Type(() => Shape, { discriminator: { ...discriminator, fallback: () => Unknown } })
        shapes: Shape[];

        @Type(() => Shape, {
          discriminator: { ...discriminator, fallback: () => Unknown },
          keepDiscriminatorProperty: true,
        })
        kept: Shape;
      }

      const plain = { shapes: [{ label: 'a' }, { kind: 'hexagon' }, { kind: 1 }], kept: { kind: '1' } };

      expect(await run(Holder, plain)).toStrictEqual(
        Object.assign(new Holder(), {
          shapes: [Object.assign(new Unknown(), { label: 'a' }), new Unknown(), new Square()],
          kept: Object.assign(new Unknown(), { kind: '1' }),
        }),
      );
    });

    it('and is asked once, when the discriminator is first used', async () => {
      const fallback = jest.fn(() => Unknown);
      class Holder {
        @Type(() => Shape, { discriminator: { ...discriminator, fallback } })
        shapes: Shape[];
      }
      expect(fallback).not.toHaveBeenCalled();

      await run(Holder, { shapes: [{}, { kind: 'a' }] });
      await run(Holder, { shapes: [{ kind: 'circle' }] });

      expect(fallback).toHaveBeenCalledTimes(1);
    });
  });

  describe('called by a function for one of its values', () => {
    it('adds the keys that lead to the value', async () => {
      class Inner {
        @Type(() => Shape, { discriminator })
        shapes: Shape[];
      }
      class Outer {
        @Expose({ name: 'the_inner' })
        @Transform(({ value }) => plainToInstance(Inner, value as object))
        inner: Inner;
      }
      const plain = { list: [{ the_inner: { shapes: [{ kind: 'circle' }, {}] } }] };
      class Holder {
        @Type(() => Outer)
        list: Outer[];
      }

      const error = await errorOf(run(Holder, plain));

      const path = ['list', 0, 'the_inner', 'shapes', 1, 'kind'];
      expect(error).toMatchObject({ path, names: ['circle', 1] });
      expect(error.message).toBe('list[0].the_inner.shapes[1].kind must be one of the following values: circle, 1');
      expect(error.cause).toBeInstanceOf(DiscriminatorError);
      expect(error.cause).toMatchObject({ path: ['shapes', 1, 'kind'], names: ['circle', 1] });
    });

    it('adds the keys of every call, when calls nest', async () => {
      class Leaf {
        @Type(() => Shape, { discriminator })
        shape: Shape;
      }
      class Branch {
        @Transform(({ value }) => plainToInstance(Leaf, value as object[]))
        leaves: Leaf[];
      }
      class Tree {
        @Transform(({ value }) => plainToInstance(Branch, value as object))
        branch: Branch;
      }

      const error = await errorOf(run(Tree, { branch: { leaves: [{ shape: { kind: 'circle' } }, { shape: {} }] } }));

      expect(error.path).toEqual(['branch', 'leaves', 1, 'shape', 'kind']);
      expect(error.cause).toMatchObject({ path: ['leaves', 1, 'shape', 'kind'] });
      expect((error.cause as DiscriminatorError).cause).toMatchObject({ path: [1, 'shape', 'kind'] });
    });

    it('adds the keys to what createInstance throws', async () => {
      class Holder {
        @Type(() => Shape)
        shapes: Shape[];
      }
      const createInstance = (cls: ClassConstructor<object>, plain: object): object => {
        if (cls === Holder) return new Holder();
        return plainToInstance(Drawing, { main: plain }).main;
      };

      const error = await errorOf(run(Holder, { shapes: [{ kind: 'circle' }, {}] }, { createInstance }));

      expect(error.path).toEqual(['shapes', 1, 'main', 'kind']);
    });

    it('leaves the other errors as they are', async () => {
      const failure = new TypeError('Wrong.');
      class Holder {
        @Transform(() => {
          throw failure;
        })
        a: unknown;
      }

      await expect(run(Holder, { a: 1 })).rejects.toBe(failure);
    });
  });

  // What a client sends must not cost more than it weighs, nor come back in the message.
  describe('and hostile input', () => {
    it('never puts the value received in the message', async () => {
      const kind = 'x'.repeat(1_000_000);

      const error = await errorOf(run(Drawing, { main: { kind } }));

      expect(error.message).toBe('main.kind must be one of the following values: circle, 1');
      expect(JSON.stringify(error)).not.toContain('xx');
    });

    it.each([
      ['cuts a long key', 'k'.repeat(100_000), `["${'k'.repeat(100)}..."]`],
      ['keeps a key of 100 characters', 'k'.repeat(100), `.${'k'.repeat(100)}`],
      ['escapes a line break', 'a\nb', '["a\\nb"]'],
      ['escapes a quote', 'a"]', '["a\\"]"]'],
      [
        'escapes what a terminal does not show',
        '\u2028\u2029\u0085\u202e\u2066\u200f\u061c',
        '["\\u2028\\u2029\\u0085\\u202e\\u2066\\u200f\\u061c"]',
      ],
      ['quotes an empty key', '', '[""]'],
      ['leaves an identifier of any alphabet', 'città', '.città'],
    ])('%s in the message, and gives it whole in the path', async (_rule, key, text) => {
      const error = await errorOf(run(Drawing, { record: { [key]: {} } }));

      expect(error.message).toBe(`record${text}.kind must be one of the following values: circle, 1`);
      expect(error.path).toEqual(['record', key, 'kind']);
    });

    it('gives every key of a deep path, and refuses what is deeper than maxDepth first', async () => {
      class Tree {
        @Type(() => Tree)
        child: Tree;

        @Type(() => Shape, { discriminator })
        shape: Shape;
      }
      const nested = (levels: number): object =>
        Array.from({ length: levels }).reduce<object>(child => ({ child }), { shape: { kind: 'x' } });

      const { path } = await errorOf(run(Tree, nested(60)));
      expect(path).toEqual([...Array.from({ length: 60 }, () => 'child'), 'shape', 'kind']);
      await expect(run(Tree, nested(64))).rejects.toThrow(MaxDepthExceededError);
    });
  });
});

describe('plainToInstanceAsync and the place of a promise', () => {
  class Drawing {
    @Type(() => Shape, { discriminator })
    main: Shape;

    @Type(() => Shape, { discriminator })
    shapes: Shape[];
  }
  /** A promise of a value, which resolves after a number of turns of the event loop. */
  const after = async <T>(turns: number, value: T): Promise<T> => {
    for (let turn = 0; turn < turns; turn++) await new Promise(resolve => setImmediate(resolve));
    return value;
  };

  it('keeps the keys that lead to the promise until it resolves', async () => {
    const plain = {
      shapes: [after(3, { kind: 'circle' }), after(1, { kind: 'x' }), after(2, {})],
      main: { kind: 'circle' },
    };
    expect((await errorOf(plainToInstanceAsync(Drawing, plain))).path).toEqual(['shapes', 1, 'kind']);

    const nested = after(1, { shapes: after(1, [after(1, { kind: 'circle' }), after(1, {})]) });
    expect((await errorOf(plainToInstanceAsync(Drawing, [nested]))).path).toEqual([0, 'shapes', 1, 'kind']);
  });

  it('adds the keys to the error that a promise of a @Transform function rejects with, once', async () => {
    class Outer {
      @Transform(async ({ value }) => after(1, await plainToInstanceAsync(Drawing, value as object)))
      inner: Drawing;

      @Transform(({ value }) => value)
      @Transform(({ value }) => plainToInstanceAsync(Drawing, value as object))
      twice: Drawing;
    }

    class Holder {
      @Type(() => Outer)
      outer: Outer;
    }

    const error = await errorOf(plainToInstanceAsync(Holder, [{}, { outer: { inner: { shapes: [{}] } } }]));
    expect(error.path).toEqual([1, 'outer', 'inner', 'shapes', 0, 'kind']);
    expect(error.cause).toMatchObject({ path: ['shapes', 0, 'kind'] });
    expect(error.cause).not.toHaveProperty('cause');

    const twice = await errorOf(plainToInstanceAsync(Outer, after(1, { twice: after(1, { main: {} }) })));
    expect(twice.path).toEqual(['twice', 'main', 'kind']);
    expect(twice.cause).not.toHaveProperty('cause');
  });

  it('gives the promises of plainToInstance the same error', async () => {
    const { main } = plainToInstance(Drawing, { main: after(1, { kind: 'x' }) });

    expect((await errorOf(Promise.resolve(main))).path).toEqual(['main', 'kind']);
  });
});

describe('instanceToPlain and instanceToInstance', () => {
  class Drawing {
    @Type(() => Shape, { discriminator })
    main: unknown;
  }

  it('never throw a DiscriminatorError: a wrong name is there a mistake of the program', async () => {
    const drawing = Object.assign(new Drawing(), { main: { kind: 'x', label: 'a' } });

    expect(instanceToPlain(drawing)).toEqual({ main: { kind: 'x', label: 'a' } });
    expect(await instanceToPlainAsync(drawing)).toEqual({ main: { kind: 'x', label: 'a' } });
    expect(instanceToInstance(drawing)).toStrictEqual(drawing);
    expect(await instanceToInstanceAsync(drawing)).toStrictEqual(drawing);
  });

  it('leave the error of a function that calls plainToInstance as it is', async () => {
    const cause = await errorOf(plainToInstanceAsync(Drawing, { main: {} }));
    class Holder {
      @Transform(() => {
        throw cause;
      })
      a = 1;
    }

    expect(() => instanceToPlain(new Holder())).toThrow(cause);
    await expect(instanceToInstanceAsync(new Holder())).rejects.toBe(cause);
  });
});

// An application may load the ESM and the CommonJS build, whose classes are distinct.
describe('the errors of another copy of the library', () => {
  let other: typeof import('../../src/index');
  jest.isolateModules(() => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    other = require('../../src/index') as typeof import('../../src/index');
  });

  it('are instances of the class of the same name', () => {
    const discriminatorError = new other.DiscriminatorError(['kind'], ['circle']);
    const depthError = new other.MaxDepthExceededError(3);

    expect(other.DiscriminatorError).not.toBe(DiscriminatorError);
    expect(discriminatorError instanceof DiscriminatorError).toBe(true);
    expect(depthError instanceof MaxDepthExceededError).toBe(true);
    expect(new DiscriminatorError([], []) instanceof other.DiscriminatorError).toBe(true);
    expect(discriminatorError instanceof MaxDepthExceededError).toBe(false);
    expect(depthError instanceof DiscriminatorError).toBe(false);
  });

  it('are no instances of a subclass, which the other copy does not have', () => {
    class OwnError extends DiscriminatorError {}
    class OwnDepthError extends MaxDepthExceededError {}

    expect(new OwnError(['kind'], []) instanceof OwnError).toBe(true);
    expect(new OwnError(['kind'], []) instanceof other.DiscriminatorError).toBe(true);
    expect(new other.DiscriminatorError(['kind'], []) instanceof OwnError).toBe(false);
    expect(new DiscriminatorError(['kind'], []) instanceof OwnError).toBe(false);
    expect(new other.MaxDepthExceededError(1) instanceof OwnDepthError).toBe(false);
  });

  it.each([null, undefined, 'DiscriminatorError', 1, {}, new TypeError('a'), { name: 'DiscriminatorError' }])(
    'are not %p',
    value => {
      expect((value as unknown) instanceof DiscriminatorError).toBe(false);
      expect((value as unknown) instanceof MaxDepthExceededError).toBe(false);
    },
  );

  it('get the keys of the transformation whose function throws them', async () => {
    const cause = new other.DiscriminatorError(['kind'], ['circle']);
    class Holder {
      @Transform(() => {
        throw cause;
      })
      shape: unknown;
    }

    const error = await errorOf(plainToInstanceAsync(Holder, { shape: 1 }));

    expect(Object.getPrototypeOf(error)).toBe(DiscriminatorError.prototype);
    expect(error).toMatchObject({ path: ['shape', 'kind'], names: ['circle'] });
    expect(error.cause).toBe(cause);
  });
});
