import {
  type ClassTransformOptions,
  Expose,
  instanceToInstance,
  instanceToInstanceAsync,
  instanceToPlain,
  instanceToPlainAsync,
  MaxDepthExceededError,
  plainToInstance,
  plainToInstanceAsync,
  Transform,
  type TransformFnParams,
  Type,
} from '../../src/index';

// JSON has no functions: a plain object goes without those that the value holds, and an @Expose on a method, or on a
// property that holds a function, writes what it returns.

type ToPlain = (value: unknown, options?: ClassTransformOptions) => unknown;

const toPlain: [string, ToPlain][] = [
  ['instanceToPlain', instanceToPlain],
  ['instanceToPlainAsync', instanceToPlainAsync],
];

class Photo {
  @Expose({ name: 'photo_url' })
  url: string;

  constructor(url = '') {
    this.url = url;
  }
}

describe.each(toPlain)('%s and the functions', (_name, run) => {
  it('leaves out those that properties hold, without a call and without a key, whatever exposeUnsetFields says', async () => {
    const save = jest.fn(() => 'saved');
    class Task {
      id = 1;
      save = save;
      notify = (): string => 'notified';
    }

    expect(Object.keys((await run(new Task())) as object)).toEqual(['id']);
    expect(Object.keys((await run(new Task(), { exposeUnsetFields: true })) as object)).toEqual(['id']);
    expect(await run([new Task()])).toEqual([{ id: 1 }]);
    expect(save).not.toHaveBeenCalled();
  });

  it('leaves out those of plain objects, of Maps and of records, at any depth', async () => {
    const call = jest.fn();
    class Report {
      data = { call, list: [{ call, id: 1 }], id: 2 };
      map = new Map<string, unknown>([
        ['call', call],
        ['id', 3],
      ]);

      @Type(() => Photo, { collection: Object })
      record: Record<string, unknown> = { call, photo: new Photo('a.jpg') };
    }
    const report = (await run(new Report())) as Record<'data' | 'map' | 'record', object>;

    expect(report).toEqual({
      data: { list: [{ id: 1 }], id: 2 },
      map: { id: 3 },
      record: { photo: { photo_url: 'a.jpg' } },
    });
    expect([report.data, report.map, report.record].map(object => 'call' in object)).toEqual([false, false, false]);
    expect(call).not.toHaveBeenCalled();
  });

  it('keeps those of arrays and Sets, so that the other elements keep their place', async () => {
    const call = jest.fn();
    const { list, set } = (await run({ list: [1, call, 3], set: new Set([call, 2]) })) as Record<string, unknown[]>;

    expect(list).toEqual([1, call, 3]);
    expect(set).toEqual([call, 2]);
    expect(JSON.stringify(list)).toBe('[1,null,3]');
    expect(call).not.toHaveBeenCalled();
  });

  it('writes what those with @Expose() return, called with the object as this', async () => {
    class Task {
      id = 1;

      @Expose()
      label(): string {
        return `Task ${String(this.id)}`;
      }

      @Expose({ name: 'short_label' })
      short = (): string => `T${String(this.id)}`;

      @Expose()
      get compute() {
        return function (this: Task): number {
          return this.id * 10;
        };
      }

      @Expose({ path: ['meta', 'state'] })
      state = (): string => 'open';
    }

    expect(await run(new Task())).toEqual({
      id: 1,
      short_label: 'T1',
      label: 'Task 1',
      compute: 10,
      meta: { state: 'open' },
    });
  });

  it('transforms what they return as the value of the property', async () => {
    class Album {
      @Expose()
      cover(): Photo {
        return new Photo('cover.jpg');
      }

      @Expose()
      @Type(() => Photo)
      photos = (): unknown => new Map([['first', { url: 'a.jpg' }]]);

      @Expose()
      list(): unknown[] {
        return [new Photo('b.jpg'), new Date(0)];
      }
    }

    expect(await run(new Album())).toEqual({
      cover: { photo_url: 'cover.jpg' },
      photos: { first: { photo_url: 'a.jpg' } },
      list: [{ photo_url: 'b.jpg' }, new Date(0)],
    });
  });

  it('finds the circular references in what they return', async () => {
    class Node {
      id = 1;

      @Expose()
      self(): this {
        return this;
      }
    }
    const attempt = (options?: ClassTransformOptions) => Promise.resolve().then(() => run(new Node(), options));

    await expect(attempt({ enableCircularCheck: true })).resolves.toEqual({ id: 1 });
    await expect(attempt()).rejects.toThrow(MaxDepthExceededError);
  });

  it('calls those with an @Expose of this direction, group and version only', async () => {
    class Task {
      @Expose({ groups: ['admin'] })
      forAdmins = (): string => 'admin';

      @Expose({ since: 2 })
      fromTwo = (): string => 'two';

      @Expose({ toClassOnly: true })
      written = (): string => 'written';
    }

    expect(Object.keys((await run(new Task(), { version: 1 })) as object)).toEqual([]);
    expect(await run(new Task(), { version: 2, groups: ['admin'] })).toEqual({ forAdmins: 'admin', fromTwo: 'two' });
  });

  it('calls none with ignoreDecorators', async () => {
    const label = jest.fn(() => 'a');
    class Task {
      id = 1;

      @Expose()
      label = label;
    }

    expect(Object.keys((await run(new Task(), { ignoreDecorators: true })) as object)).toEqual(['id']);
    expect(label).not.toHaveBeenCalled();
  });

  it('gives the function itself to the @Transform functions, and goes on with what they return', async () => {
    class Task {
      id = 1;

      @Transform(({ value, obj }: TransformFnParams<() => string>) => `${value.call(obj)}!`)
      called = function (this: Task): string {
        return `Task ${String(this.id)}`;
      };

      @Transform(({ value }) => typeof value)
      typed = (): string => 'a';

      @Transform(({ value }) => value)
      kept = (): string => 'b';

      // One that a function gives is treated as one that the property holds.
      @Transform(() => () => 'c')
      made = 1;

      @Expose()
      @Transform(() => () => 'd')
      exposed = 1;
    }
    const plain = (await run(new Task())) as object;

    expect(plain).toEqual({ id: 1, called: 'Task 1!', typed: 'function', exposed: 'd' });
    expect(Object.keys(plain)).toEqual(['id', 'called', 'typed', 'exposed']);
  });

  it('leaves out a function that they return', async () => {
    class Task {
      id = 1;

      @Expose()
      factory(): unknown {
        return () => 'a';
      }

      @Expose({ path: ['meta', 'factory'] })
      nested(): unknown {
        return () => 'b';
      }
    }

    expect(Object.keys((await run(new Task())) as object)).toEqual(['id']);
  });

  it('leaves out a class, which cannot be called, with and without @Expose()', async () => {
    class Column {
      type = Date;
      model = Photo;

      @Expose()
      exposedType = Date;

      @Expose()
      exposedModel = Photo;

      name = 'at';
    }

    expect(Object.keys((await run(new Column())) as object)).toEqual(['name']);
  });
});

describe('functions and promises', () => {
  class Task {
    @Expose()
    photo(): Promise<Photo> {
      return Promise.resolve(new Photo('a.jpg'));
    }

    @Expose()
    factory(): Promise<unknown> {
      return Promise.resolve(() => 'a');
    }
  }

  it('gives a promise of what the promise that a function returns resolves to, in instanceToPlain', async () => {
    const { photo } = instanceToPlain(new Task());

    expect(photo).toBeInstanceOf(Promise);
    expect(await photo).toEqual({ photo_url: 'a.jpg' });
  });

  it('gives what that promise resolves to in instanceToPlainAsync, unless it is a function', async () => {
    const plain = await instanceToPlainAsync(new Task());

    expect(plain).toEqual({ photo: { photo_url: 'a.jpg' } });
    expect(Object.keys(plain)).toEqual(['photo']);
  });

  it('calls the function that the promise of a property resolves to in instanceToPlainAsync, with @Expose() only', async () => {
    class Lazy {
      held = Promise.resolve(() => 'a');

      @Expose()
      exposed = Promise.resolve(() => 'b');
    }
    const plain = await instanceToPlainAsync(new Lazy());

    expect(Object.keys(plain)).toEqual(['exposed']);
    expect(plain.exposed).toBe('b');
  });

  it('treats a function that a @Transform function resolves to as one that the property holds', async () => {
    class Made {
      @Transform(() => Promise.resolve(() => 'a'))
      held = 1;

      @Expose()
      @Transform(() => Promise.resolve(() => 'b'))
      exposed = 1;
    }
    const plain = await instanceToPlainAsync(new Made());

    expect(Object.keys(plain)).toEqual(['exposed']);
    expect(plain.exposed).toBe('b');
  });

  it('rejects instanceToPlainAsync when the promise that a function returns rejects', async () => {
    class Failing {
      @Expose()
      load(): Promise<never> {
        return Promise.reject(new Error('Not loaded.'));
      }
    }

    await expect(instanceToPlainAsync(new Failing())).rejects.toThrow('Not loaded.');
  });
});

describe('the transformations that make instances', () => {
  // typestack/class-transformer#596
  it('keep the functions that the value holds as they are, without a call', async () => {
    const compare = jest.fn();
    class Table {
      compare: unknown;

      @Expose()
      exposed: unknown;

      data: unknown;
    }
    const plain = { compare, exposed: compare, data: { compare, type: Photo } };
    const table = Object.assign(new Table(), plain);

    for (const result of [
      plainToInstance(Table, plain),
      await plainToInstanceAsync(Table, plain),
      instanceToInstance(table),
      await instanceToInstanceAsync(table),
    ]) {
      expect(result).toBeInstanceOf(Table);
      expect(result).toEqual(plain);
    }
    expect(compare).not.toHaveBeenCalled();
  });
});

it('a function that the constructor gives to a field stays the one of the new instance', () => {
  class Task {
    id = 1;
    save = (): string => `saved by ${this.id}`;
  }
  const task = Object.assign(new Task(), { id: 2 });

  const copy = instanceToInstance(task, { strategy: 'exposeAll' });
  copy.id = 3;

  expect(copy.save()).toBe('saved by 3');
  const made = plainToInstance(Task, { id: 4, save: 'text' });
  expect(made.save()).toBe('saved by 4');
});

describe('an accessor whose getter fails before its setter has run', () => {
  class Lazy {
    #name: string | undefined;

    @Expose()
    get name(): string {
      if (this.#name === undefined) throw new Error('The name is not set.');
      return this.#name;
    }
    set name(value: string) {
      this.#name = value;
    }
  }

  it('receives its value', async () => {
    const lazy = plainToInstance(Lazy, { name: 'Ada' });

    expect(lazy.name).toBe('Ada');
    expect(instanceToInstance(lazy).name).toBe('Ada');
    expect((await plainToInstanceAsync(Lazy, { name: Promise.resolve('Ada') })).name).toBe('Ada');
  });

  it('is not read when the plain object lacks it', () => {
    expect(() => plainToInstance(Lazy, {}).name).toThrow('The name is not set.');
    expect(plainToInstance(Lazy, {})).toBeInstanceOf(Lazy);
  });
});
