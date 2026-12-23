import {
  type ClassTransformOptions,
  ClassTransformer,
  Exclude,
  instanceToInstance,
  instanceToInstanceAsync,
  instanceToPlain,
  instanceToPlainAsync,
  plainToInstance,
  plainToInstanceAsync,
  Transform,
  type TransformFnParams,
  TransformInstanceToInstance,
  TransformInstanceToPlain,
  TransformPlainToInstance,
  Type,
} from '../../src/index';

// The context option gives the functions of the decorators what they need from outside the value, such as the user of a
// request.

/** Makes an instance with the properties given, which its class declares without values. */
function make<T extends object>(cls: new () => T, properties: object = {}): T {
  return Object.assign(new cls(), properties);
}

/** Every context that a function of the classes below received, with the kind of the function. */
let seen: [string, unknown][] = [];

beforeEach(() => {
  seen = [];
});

class Product {
  name: string;
}

class Line {
  @Type(({ context }) => {
    seen.push(['type', context]);
    return Product;
  })
  product: Product;

  @Exclude({
    if: ({ context }) => {
      seen.push(['if', context]);
      return false;
    },
  })
  margin: number;

  @Transform(({ value, context }) => {
    seen.push(['transform', context]);
    return value;
  })
  amount: number;
}

class Order {
  @Type(() => Line)
  lines: Line[];
}

const plain = { lines: [{ product: { name: 'a' }, margin: 1, amount: 2 }] };
const makeOrder = (): Order => {
  const [line] = plain.lines;
  return make(Order, { lines: [make(Line, { ...line, product: make(Product, line?.product) })] });
};

const transformer = new ClassTransformer();
const all: [string, (options?: ClassTransformOptions) => unknown][] = [
  ['plainToInstance', options => plainToInstance(Order, plain, options)],
  ['plainToInstanceAsync', options => plainToInstanceAsync(Order, plain, options)],
  ['instanceToPlain', options => instanceToPlain(makeOrder(), options)],
  ['instanceToPlainAsync', options => instanceToPlainAsync(makeOrder(), options)],
  ['instanceToInstance', options => instanceToInstance(makeOrder(), options)],
  ['instanceToInstanceAsync', options => instanceToInstanceAsync(makeOrder(), options)],
  ['ClassTransformer', options => transformer.instanceToPlain(makeOrder(), options)],
  [
    '@TransformPlainToInstance',
    options => {
      class Orders {
        @TransformPlainToInstance(Order, options)
        read(): unknown {
          return plain;
        }
      }
      return new Orders().read();
    },
  ],
  [
    '@TransformInstanceToPlain',
    options => {
      class Orders {
        @TransformInstanceToPlain(options)
        write(): unknown {
          return makeOrder();
        }
      }
      return new Orders().write();
    },
  ],
  [
    '@TransformInstanceToInstance',
    options => {
      class Orders {
        @TransformInstanceToInstance(options)
        copy(): unknown {
          return makeOrder();
        }
      }
      return new Orders().copy();
    },
  ],
];

/** An object that throws when anything reads it, writes it or asks something about it. */
function makeUntouchable(): object {
  const handler = new Proxy(
    {},
    {
      get: (_target, trap) => () => {
        throw new Error(`Nothing may touch the context, but the ${String(trap)} trap was called.`);
      },
    },
  );
  return new Proxy({}, handler);
}

describe.each(all)('the context, in %s', (_name, run) => {
  it('reaches the functions of @Transform and @Type and the conditions of @Exclude, at any depth, untouched', async () => {
    const context = makeUntouchable();

    await run({ context });

    expect(seen.map(([kind]) => kind).sort()).toEqual(['if', 'transform', 'type']);
    expect(seen.filter(([, received]) => received !== context)).toEqual([]);
  });

  it('is undefined without the option', async () => {
    await run();

    expect(seen).toHaveLength(3);
    expect(seen.map(([, context]) => context)).toEqual([undefined, undefined, undefined]);
  });
});

describe('the context', () => {
  interface Session {
    isAdmin: boolean;
  }

  // typestack/class-transformer#900
  it('lets a request decide what goes out, with one set of classes and no groups', () => {
    class Item {
      name: string;

      @Transform<number, Item, Session>(({ value, context }) => (context.isAdmin ? value : 0))
      margin: number;

      @Exclude({ if: ({ context }: TransformFnParams<string, Item, Session>) => !context.isAdmin })
      supplier: string;
    }
    const item = make(Item, { name: 'a', margin: 3, supplier: 'b' });
    const write = (isAdmin: boolean): object => {
      const options: ClassTransformOptions<Session> = { context: { isAdmin } };
      return instanceToPlain(item, options);
    };

    expect(write(true)).toEqual({ name: 'a', margin: 3, supplier: 'b' });
    expect(write(false)).toEqual({ name: 'a', margin: 0 });
  });

  it('may be a value of any type', () => {
    class Item {
      @Transform<number, Item, number>(({ value, context }) => value * context)
      price: number;
    }

    expect(plainToInstance(Item, { price: 2 }, { context: 3 })).toEqual({ price: 6 });
  });

  it('is in the options too, for the transformation that a function runs by itself', () => {
    class Label {
      @Transform(({ value, context }) => `${String(value)}-${String(context)}`)
      text: string;
    }
    class Card {
      @Transform(({ value, options }) => plainToInstance(Label, value as object, options))
      label: Label;
    }

    expect(plainToInstance(Card, { label: { text: 'a' } }, { context: 'it' }).label).toEqual({ text: 'a-it' });
  });

  it('comes with the options given to the transformation, and only those', () => {
    const received: ClassTransformOptions[] = [];
    class Item {
      @Transform(({ value, options }) => {
        received.push(options);
        return value;
      })
      price = 1;
    }
    const options = { context: 3, version: 2 };

    instanceToPlain(new Item(), options);
    instanceToPlain(new Item());

    expect(received).toStrictEqual([options, {}]);
  });
});
