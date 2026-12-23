import {
  type ClassConstructor,
  ClassTransformer,
  type ClassTransformOptions,
  Exclude,
  Expose,
  instanceToInstance,
  instanceToInstanceAsync,
  instanceToPlain,
  instanceToPlainAsync,
  plainToInstance,
  plainToInstanceAsync,
  type TargetMap,
  Transform,
  TransformInstanceToPlain,
  type TransformFnParams,
  TransformPlainToInstance,
  Type,
} from '../../src/index';

// JSON has no bigint, and a number loses digits past 2^53: the plain objects hold the decimal text of a bigint. The
// texts that become one, and those that do not, are in conversions.spec.ts.

const digits = '9007199254740993123';
const id = 9007199254740993123n;

type ToInstance = <T extends object>(
  cls: ClassConstructor<T>,
  plain: object,
  options?: ClassTransformOptions,
) => T | Promise<T>;

const toInstance: [string, ToInstance][] = [
  ['plainToInstance', plainToInstance],
  ['plainToInstanceAsync', plainToInstanceAsync],
];

const toPlain: [string, (value: unknown, options?: ClassTransformOptions) => unknown][] = [
  ['instanceToPlain', instanceToPlain],
  ['instanceToPlainAsync', instanceToPlainAsync],
];

const toCopy: [string, <T>(value: T) => T | Promise<T>][] = [
  ['instanceToInstance', instanceToInstance],
  ['instanceToInstanceAsync', instanceToInstanceAsync],
];

class Account {
  @Type(() => BigInt)
  id: bigint;

  @Type(() => BigInt)
  followers: bigint[];

  @Type(() => BigInt, { collection: Set })
  blocked: Set<bigint>;

  @Type(() => BigInt, { collection: Map })
  balances: Map<string, bigint>;

  @Type(() => BigInt, { collection: Object })
  limits: Record<string, bigint>;
}

function account(): Account {
  return Object.assign(new Account(), {
    id,
    followers: [id, -1n],
    blocked: new Set([0n]),
    balances: new Map([['EUR', 4n]]),
    limits: { daily: 5n },
  });
}

const plainAccount = {
  id: digits,
  followers: [digits, '-1'],
  blocked: ['0'],
  balances: { EUR: '4' },
  limits: { daily: '5' },
};

/** Any value, in a class without decorators. */
class Box {
  content: unknown;

  constructor(content?: unknown) {
    this.content = content;
  }
}

describe.each(toInstance)('BigInt in %s', (_name, run) => {
  it('is the class of a property, of the elements of a collection, of a Map and of a record', async () => {
    expect(await run(Account, plainAccount)).toStrictEqual(account());
  });

  it('is the class that targetMaps gives to a property', async () => {
    const targetMaps: TargetMap[] = [{ target: Box, properties: { content: BigInt } }];

    expect(await run(Box, { content: digits }, { targetMaps })).toStrictEqual(new Box(id));
    expect(await run(Box, { content: ['1', 'one'] }, { targetMaps })).toStrictEqual(new Box([1n, 'one']));
  });

  it('is the class that a type function gives to some of the values', async () => {
    class Search {
      @Type(({ value }) => (typeof value === 'string' && value.length > 15 ? BigInt : Number))
      ids: (number | bigint)[];
    }

    expect((await run(Search, { ids: ['12', digits] })).ids).toEqual([12, id]);
  });

  it('gives the bigint to the functions of @Transform()', async () => {
    class Page {
      @Type(() => BigInt)
      @Transform(({ value }) => (typeof value === 'bigint' ? value + 1n : value))
      next: unknown;
    }

    expect((await run(Page, { next: digits })).next).toBe(id + 1n);
    expect((await run(Page, { next: 'last' })).next).toBe('last');
  });
});

describe('BigInt given to plainToInstance', () => {
  it('converts a value, and each value of an array, as Number does', async () => {
    const transformer = new ClassTransformer();

    for (const run of [plainToInstance, transformer.plainToInstance.bind(transformer)]) {
      expect(run(BigInt, digits)).toBe(id);
      expect(run(BigInt, ['1', 2, 3n, 'four', null])).toEqual([1n, 2n, 3n, 'four', null]);
      expect(run(BigInt, 'four')).toBe('four');
      expect(run(BigInt, undefined)).toBeUndefined();
    }
    for (const run of [plainToInstanceAsync, transformer.plainToInstanceAsync.bind(transformer)]) {
      expect(await run(BigInt, Promise.resolve(digits))).toBe(id);
      expect(await run(BigInt, ['1', Promise.resolve(2)])).toEqual([1n, 2n]);
    }
  });

  it('converts what a method with @TransformPlainToInstance(BigInt) returns', () => {
    class Accounts {
      @TransformPlainToInstance(BigInt)
      lastId(): unknown {
        return digits;
      }
    }

    expect(new Accounts().lastId()).toBe(id);
  });
});

// Each engine sets the most digits that a bigint can have, and BigInt throws for more: this one takes too many to try.
it('a text of too many digits for the engine stays as it is', () => {
  const original = globalThis.BigInt;
  const refusing = (): never => {
    throw new RangeError('Maximum BigInt size exceeded');
  };
  globalThis.BigInt = refusing as unknown as BigIntConstructor;
  try {
    expect(plainToInstance(BigInt, digits)).toBe(digits);
  } finally {
    globalThis.BigInt = original;
  }
});

describe.each(toPlain)('a bigint in %s', (_name, run) => {
  it.each<[string, () => unknown, unknown]>([
    ['by itself', () => id, digits],
    ['below zero', () => -id, `-${digits}`],
    ['in an array', () => [1n, [2n]], ['1', ['2']]],
    ['in a Set', () => new Set([1n]), ['1']],
    ['as a value of a Map', () => new Map([['one', 1n]]), { one: '1' }],
    ['as a key of a Map', () => new Map([[1n, 'one']]), { 1: 'one' }],
    ['in plain data', () => ({ a: { b: 1n } }), { a: { b: '1' } }],
    ['in an instance of a class without decorators', () => new Box(new Box(1n)), { content: { content: '1' } }],
    ['as what a toJSON returns', () => Object.assign(new Box(), { toJSON: () => 1n }), '1'],
    ['in what a toJSON returns', () => Object.assign(new Box(), { toJSON: () => ({ a: [1n] }) }), { a: ['1'] }],
    ['wrapped in an object', () => Object(1n) as object, '1'],
  ])('becomes its decimal text %s', async (_place, make, expected) => {
    expect(await run(make())).toStrictEqual(expected);
    expect(await run(new Box(make()))).toStrictEqual({ content: expected });
    expect(await run([make()])).toStrictEqual([expected]);
  });

  it('becomes its decimal text at every place that @Type() gives a class to', async () => {
    const plain = await run(account());

    expect(plain).toStrictEqual(plainAccount);
    expect(plainToInstance(Account, JSON.parse(JSON.stringify(plain)) as object)).toStrictEqual(account());
  });

  it('becomes text whatever class @Type() names', async () => {
    class Values {
      @Type(() => String)
      text = 1n;

      @Type(() => Number)
      count = 2n;

      @Type(() => Date)
      time = 3n;

      @Type(() => Box)
      box = 4n;

      @Type(() => Buffer)
      bytes = 5n;
    }

    expect(await run(new Values())).toStrictEqual({ text: '1', count: '2', time: '3', box: '4', bytes: '5' });
  });

  it('is a bigint for the functions of the decorators, whose results become text too', async () => {
    const received: unknown[] = [];
    const isBig = ({ value }: TransformFnParams): boolean => received.push(value) > 0 && (value as bigint) > 10n;
    class Order {
      @Expose()
      @Exclude({ if: isBig })
      total = 5n;

      @Exclude({ if: isBig })
      hidden = 15n;

      @Type(() => BigInt)
      @Transform(({ value }) => received.push(value) && (value as bigint) * 2n)
      doubled = id;

      @Transform(({ value }) => received.push(value) && Number(value))
      count = 7n;
    }

    expect(await run(new Order())).toStrictEqual({ total: '5', doubled: String(id * 2n), count: 7 });
    expect(received).toEqual(expect.arrayContaining([5n, 15n, id, 7n]));
  });
});

it('a promise of a bigint resolves to its decimal text in instanceToPlain', async () => {
  const { content } = instanceToPlain(new Box(Promise.resolve(id))) as unknown as { content: Promise<unknown> };

  expect(await content).toBe(digits);
  expect(await instanceToPlainAsync(new Box(Promise.resolve(id)))).toStrictEqual({ content: digits });
});

it('@TransformInstanceToPlain() writes the decimal text of a bigint', () => {
  class Accounts {
    @TransformInstanceToPlain()
    first(): Account {
      return account();
    }
  }

  expect(new Accounts().first()).toStrictEqual(plainAccount);
});

describe.each(toCopy)('a bigint in %s', (_name, run) => {
  it('stays a bigint, with @Type() and without', async () => {
    expect(await run(account())).toStrictEqual(account());
    expect(await run(new Box([1n, new Map([[2n, 3n]])]))).toStrictEqual(new Box([1n, new Map([[2n, 3n]])]));
    expect(await run(id)).toBe(id);
  });
});

it('a typed array of bigints gives the list of their texts in a plain object, and a copy keeps its class', () => {
  class Report {
    ids = new BigInt64Array([1n, -2n]);
    sizes = new BigUint64Array([3n]);
  }

  expect(JSON.stringify(instanceToPlain(new Report()))).toBe('{"ids":["1","-2"],"sizes":["3"]}');
  expect(instanceToInstance(new Report())).toEqual(new Report());
});
