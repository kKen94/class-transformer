import {
  type ClassTransformOptions,
  Exclude,
  Expose,
  instanceToInstance,
  instanceToInstanceAsync,
  instanceToPlain,
  instanceToPlainAsync,
  plainToInstance,
  plainToInstanceAsync,
  Type,
} from '../../src/index';

class Label {
  @Expose()
  text: string;

  hidden: string;
}

class Undecorated {
  id = 1;
}

class Product {
  @Expose()
  id: number;

  @Expose()
  metadata: unknown;

  @Expose()
  @Type(() => Object)
  typed: unknown;

  @Expose()
  @Type(() => Object, { collection: Object })
  record: unknown;

  notExposed: unknown;
}

const label = (): Label => Object.assign(new Label(), { text: 'a', hidden: 'b' });

type Transformation = (value: Product, options: ClassTransformOptions) => unknown;

const transformations: [string, Transformation][] = [
  ['plainToInstance', (value, options) => plainToInstance(Product, value, options)],
  ['plainToInstanceAsync', (value, options) => plainToInstanceAsync(Product, value, options)],
  ['instanceToPlain', instanceToPlain],
  ['instanceToPlainAsync', instanceToPlainAsync],
  ['instanceToInstance', instanceToInstance],
  ['instanceToInstanceAsync', instanceToInstanceAsync],
];

// A strategy chooses the properties of a class, whose decorators say which are exposed. An object without a class has
// no decorators: it is data, such as the document of a JSON column, which goes through whole.
describe.each(transformations)('%s and an object without a class', (_name, run) => {
  const data = () => ({
    a: 1,
    nested: { b: [{ c: 2, d: { e: null } }] },
    list: [[{ f: 3 }]],
    dates: { at: new Date(0) },
  });
  const make = (properties: Partial<Product>): Product => Object.assign(new Product(), properties);

  it.each<[string, ClassTransformOptions]>([
    ["strategy: 'excludeAll'", { strategy: 'excludeAll' }],
    ['excludeExtraneousValues', { excludeExtraneousValues: true }],
    ["excludeExtraneousValues and strategy: 'exposeAll'", { excludeExtraneousValues: true, strategy: 'exposeAll' }],
    ['no option', {}],
  ])('keeps all its keys, at any depth, with %s', async (_option, options) => {
    const product = make({
      id: 1,
      metadata: data(),
      typed: [data(), new Set([data()])],
      record: { x: data(), y: 'text' },
    });

    const result = (await run(product, options)) as Product;

    expect(result.id).toBe(1);
    expect(result.metadata).toStrictEqual(data());
    expect(result.metadata).not.toBe(product.metadata);
    const [first, second] = result.typed as [unknown, Iterable<unknown>];
    expect(first).toStrictEqual(data());
    expect([...second]).toStrictEqual([data()]);
    expect(result.record).toStrictEqual({ x: data(), y: 'text' });
  });

  it('gives the instances in it what their class and the strategy choose', async () => {
    const metadata = { label: label(), list: [label()], undecorated: new Undecorated() };

    const result = (await run(make({ metadata }), { strategy: 'excludeAll' })) as Product;

    expect(JSON.parse(JSON.stringify(result.metadata))).toMatchObject({
      label: { text: 'a' },
      list: [{ text: 'a' }],
    });
    expect(JSON.stringify(result.metadata)).not.toContain('hidden');
  });

  it('leaves out the keys with an excluded prefix, and __proto__', async () => {
    const metadata = JSON.parse('{"_id":1,"id":2,"__proto__":{"isAdmin":true},"nested":{"_rev":3}}') as object;

    const { metadata: result } = (await run(make({ metadata }), { excludePrefixes: ['_'] })) as Product;

    expect(result).toStrictEqual({ id: 2, nested: {} });
    expect(result).not.toHaveProperty('isAdmin');
  });

  it('leaves out its undefined values without exposeUnsetFields', async () => {
    const options = { exposeUnsetFields: false, strategy: 'excludeAll' } as const;

    const { metadata } = (await run(make({ metadata: { a: undefined, b: { c: undefined } } }), options)) as Product;

    expect(metadata).toStrictEqual({ b: {} });
  });
});

describe('an object without a class given to a transformation', () => {
  type Run = (value: object, options: ClassTransformOptions) => unknown;
  const runs: Run[] = [instanceToPlain, instanceToPlainAsync, instanceToInstance, instanceToInstanceAsync];
  const plain = (): object => ({ id: 1, _rev: 2, author: { name: 'Ada', roles: [{ id: 3 }] } });

  it.each<ClassTransformOptions>([{ strategy: 'excludeAll' }, { excludeExtraneousValues: true }])(
    'keeps all its keys with %j, by itself and in a list, a Set and a Map',
    async options => {
      for (const run of runs) {
        expect(await run(plain(), options)).toStrictEqual(plain());
        expect(await run([plain()], options)).toStrictEqual([plain()]);
        expect([...((await run(new Set([plain()]), options)) as Iterable<unknown>)]).toStrictEqual([plain()]);
      }
      expect(instanceToPlain(new Map([['a', plain()]]), options)).toStrictEqual({ a: plain() });
      expect(instanceToInstance(new Map([['a', plain()]]), options)).toStrictEqual(new Map([['a', plain()]]));
    },
  );
});

describe('the strategy and the classes', () => {
  it('leave a class without decorators nothing to expose', () => {
    expect(instanceToPlain(new Undecorated(), { strategy: 'excludeAll' })).toEqual({});
    expect(plainToInstance(Undecorated, { id: 2, other: 3 }, { strategy: 'excludeAll' })).toStrictEqual(
      new Undecorated(),
    );
  });

  // The answer to typestack/class-transformer#1164.
  it('let the decorator of a nested class come before the strategy of the options', () => {
    @Expose()
    class Address {
      city = 'Rome';
    }
    class Contact {
      @Expose()
      address = new Address();

      phone = '1';
    }

    expect(instanceToPlain(new Contact(), { strategy: 'excludeAll' })).toEqual({ address: { city: 'Rome' } });
  });

  // A property without a type is what the client sent: its validation says what it may be.
  it('let the data of an exposed property without a type through, query operators included', () => {
    class Login {
      @Expose()
      name: string;

      @Expose()
      password: string;
    }
    const plain = JSON.parse('{"name":"ada","password":{"$gt":""},"isAdmin":true}') as object;

    const login = plainToInstance(Login, plain, { strategy: 'excludeAll' });

    expect(login).toStrictEqual(Object.assign(new Login(), { name: 'ada', password: { $gt: '' } }));
  });

  it('apply to the instances that the data of a property holds', () => {
    @Exclude()
    class Holder {
      @Expose()
      data = { label: label() };
    }

    expect(instanceToPlain(new Holder(), { excludeExtraneousValues: true })).toEqual({
      data: { label: { text: 'a' } },
    });
  });
});
