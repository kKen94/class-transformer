import {
  type ClassConstructor,
  Expose,
  instanceToInstance,
  instanceToPlain,
  plainToInstance,
  Type,
} from '../../src/index';

// The createInstance option builds the instances of the classes, for classes whose constructors need arguments.
describe('the createInstance option', () => {
  class Money {
    readonly currency: string;
    amount = 0;

    constructor(currency: string) {
      if (typeof currency !== 'string') throw new TypeError('Money needs a currency.');
      this.currency = currency;
    }
  }

  abstract class Item {
    name: string;
  }

  class Book extends Item {
    pages: number;
  }

  class Invoice {
    @Type(() => Money)
    total: Money;

    @Type(() => Money)
    lines: Money[];

    @Type(() => Money, { collection: Map })
    byTax: Map<string, Money>;

    @Type(() => Money, { collection: Object })
    byCustomer: Record<string, Money>;

    @Type(() => Date)
    issuedAt: Date;

    @Type(() => Item, { discriminator: { property: 'kind', subTypes: [{ value: Book, name: 'book' }] } })
    item: Item;
  }

  /** Builds a Money from the currency of its source, and any other class with new. */
  const build = (cls: ClassConstructor<object>, source: object): object => {
    if (cls === Money) return new Money(String((source as { currency?: unknown }).currency));
    return new cls();
  };

  it('builds each instance from its class and the object it comes from', () => {
    const calls: [string, object][] = [];
    const createInstance = (cls: ClassConstructor<object>, source: object): object => {
      calls.push([cls.name, source]);
      return build(cls, source);
    };
    const plain = {
      total: { currency: 'EUR', amount: 10 },
      lines: [{ currency: 'USD', amount: 1 }],
      byTax: { vat: { currency: 'CHF', amount: 2 } },
      byCustomer: { ada: { currency: 'GBP', amount: 3 } },
      issuedAt: '2026-12-16T10:00:00Z',
      item: { kind: 'book', name: 'Dune', pages: 412 },
    };
    const invoice = plainToInstance(Invoice, plain, { createInstance });

    expect(invoice.total).toEqual(Object.assign(new Money('EUR'), { amount: 10 }));
    expect(invoice.lines[0]?.currency).toBe('USD');
    expect(invoice.byTax.get('vat')?.currency).toBe('CHF');
    expect(invoice.byCustomer.ada?.currency).toBe('GBP');
    expect(invoice.item).toBeInstanceOf(Book);
    expect(calls.map(([name]) => name)).toEqual(['Invoice', 'Money', 'Money', 'Money', 'Money', 'Book']);
    expect(calls[0]?.[1]).toBe(plain);
    expect(calls[1]?.[1]).toBe(plain.total);
    expect(invoice.issuedAt).toBeInstanceOf(Date);
    expect(invoice.byTax).toBeInstanceOf(Map);
  });

  it('may give an object made from the prototype of the class, without its constructor', () => {
    const money = plainToInstance(
      Money,
      { currency: 'EUR', amount: 5 },
      {
        createInstance: cls => Object.create(cls.prototype as object) as object,
      },
    );

    expect(money).toBeInstanceOf(Money);
    expect(money).toEqual(Object.assign(Object.create(Money.prototype) as object, { currency: 'EUR', amount: 5 }));
  });

  it('builds the instances that instanceToInstance makes, from the instances it copies', () => {
    const sources: object[] = [];
    const total = Object.assign(new Money('EUR'), { amount: 10 });
    const invoice = Object.assign(new Invoice(), { total });
    const copy = instanceToInstance(invoice, {
      createInstance: (cls, source) => {
        sources.push(source);
        return build(cls, source);
      },
    });

    expect(copy.total).toEqual(total);
    expect(copy.total).not.toBe(total);
    expect(sources).toEqual([invoice, total]);
  });

  it('builds the subclasses of Array, Set and Map that instanceToInstance copies, from the collections it copies', () => {
    class Lines extends Array<Money> {
      readonly currency: string;

      constructor(currency: string) {
        super();
        this.currency = currency;
      }
    }
    class Tags extends Set<string> {}
    class Ledger extends Map<string, Money> {}
    const lines = Object.assign(new Lines('EUR'), { 0: new Money('EUR') });
    const tags = new Tags(['paid']);
    const ledger = new Ledger([['vat', new Money('CHF')]]);
    const sources: object[] = [];
    const createInstance = (cls: ClassConstructor<object>, source: object): object => {
      sources.push(source);
      return cls === Lines ? new Lines((source as Lines).currency) : build(cls, source);
    };

    const copy = instanceToInstance({ lines, tags, ledger, plain: [1], set: new Set([1]) }, { createInstance });

    expect(copy.lines).toBeInstanceOf(Lines);
    expect(copy.lines.currency).toBe('EUR');
    expect(copy.lines[0]).toEqual(new Money('EUR'));
    expect(copy.tags).toBeInstanceOf(Tags);
    expect([...copy.tags]).toEqual(['paid']);
    expect(copy.ledger).toBeInstanceOf(Ledger);
    expect(copy.ledger.get('vat')?.currency).toBe('CHF');
    // Array, Set and Map themselves, and plain objects, never call it.
    expect(sources).toEqual([lines, lines[0], tags, ledger, ledger.get('vat')]);
  });

  it.each<[string, string, new () => object, object[]]>([
    ['array', 'Array', class Lines extends Array<string> {}, [new Set(), new Map(), {}]],
    ['Set', 'Set', class Tags extends Set<string> {}, [[], new Map(), {}]],
    ['Map', 'Map', class Ledger extends Map<string, string> {}, [[], new Set(), {}]],
  ])(
    'throws a TypeError that names the subclass when it does not return a new, empty %s',
    (kind, base, cls, others) => {
      // An object made from the prototype of the subclass holds no data of the collection either.
      const results: [unknown, string][] = [
        ...others.map((other): [unknown, string] => [other, 'another object']),
        [Object.create(cls.prototype), 'another object'],
        [null, 'null'],
        [5, 'a number'],
      ];
      for (const [result, shown] of results) {
        expect(() => instanceToInstance(new cls(), { createInstance: () => result as object })).toThrow(
          new TypeError(
            `createInstance returned ${shown} for ${cls.name}, a subclass of ${base}: it must return a new, empty ${kind}.`,
          ),
        );
      }
    },
  );

  it.each<[string, string, (item: object) => Iterable<unknown> & object]>([
    ['array', 'Array', item => class Lines extends Array<object> {}.from([item])],
    ['Set', 'Set', item => new (class Tags extends Set<object> {})([item])],
    ['Map', 'Map', item => new (class Ledger extends Map<string, object> {})([['vat', item]])],
  ])(
    'throws a TypeError when it returns the %s it copies, or one that is not empty, and leaves the source as it is',
    (kind, base, make) => {
      const item = { id: 1 };
      const source = make(item);
      const error = (shown: string): TypeError =>
        new TypeError(
          `createInstance returned ${shown} for ${source.constructor.name}, a subclass of ${base}: it must return a ` +
            `new, empty ${kind}.`,
        );
      // A constructor that takes the data of a collection fills the new one with the elements of the source.
      const fromSource = (cls: ClassConstructor<object>, from: object): object =>
        new (cls as new (data: object) => object)(from);

      expect(() => instanceToInstance(source, { createInstance: (_cls, from) => from })).toThrow(
        error('the collection being copied'),
      );
      // An empty one too: the copy would be the collection itself.
      const empty = new (source.constructor as new () => object)();
      expect(() => instanceToInstance(empty, { createInstance: (_cls, from) => from })).toThrow(
        error('the collection being copied'),
      );
      expect(() => instanceToInstance(source, { createInstance: fromSource })).toThrow(
        error('a collection that is not empty'),
      );
      // The source still holds its one element or entry, which no copy replaced.
      expect([...source]).toHaveLength(1);
      expect([...source].flat()).toContain(item);
    },
  );

  it('is not called by instanceToPlain, which makes plain objects', () => {
    const createInstance = jest.fn(build);
    const invoice = Object.assign(new Invoice(), { total: new Money('EUR') });

    expect(instanceToPlain(invoice, { createInstance })).toEqual({ total: { currency: 'EUR', amount: 0 } });
    expect(createInstance).not.toHaveBeenCalled();
  });

  it('is not called for the objects without a class, the Maps and the built-in values', () => {
    const createInstance = jest.fn(build);

    expect(plainToInstance(Object, { a: 1 }, { createInstance })).toEqual({ a: 1 });
    expect(plainToInstance(Map, { a: 1 }, { createInstance })).toEqual(new Map([['a', 1]]));
    expect(plainToInstance(Date, '2026-12-16T10:00:00Z', { createInstance })).toBeInstanceOf(Date);
    expect(createInstance).not.toHaveBeenCalled();
  });

  it('keeps the values it sets with exposeDefaultValues', () => {
    const money = plainToInstance(
      Money,
      { currency: 'EUR' },
      {
        exposeDefaultValues: true,
        createInstance: cls => Object.assign(build(cls, { currency: 'EUR' }), { amount: 99 }),
      },
    );

    expect(money.amount).toBe(99);
  });

  it.each([
    [null, 'null'],
    [undefined, 'undefined'],
    ['money', 'a string'],
    [3, 'a number'],
  ])('throws a TypeError that names the class when it returns %p', (result, shown) => {
    expect(() =>
      plainToInstance(Money, { currency: 'EUR' }, { createInstance: () => result as unknown as object }),
    ).toThrow(new TypeError(`createInstance returned ${shown} for Money: it must return an object.`));
  });

  it('is called after the check of the value, which must be an object', () => {
    const createInstance = jest.fn(build);

    expect(() => plainToInstance(Money, 'EUR' as unknown as object, { createInstance })).toThrow(TypeError);
    expect(createInstance).not.toHaveBeenCalled();
  });

  it('builds the instance whose properties excludeExtraneousValues keeps, for @Expose() on the class', () => {
    @Expose()
    class Price {
      amount = 0;
      readonly currency: string;

      constructor(currency: string) {
        if (typeof currency !== 'string') throw new TypeError('Price needs a currency.');
        this.currency = currency;
      }
    }
    const createInstance = jest.fn((cls: ClassConstructor<object>) => (cls === Price ? new Price('EUR') : new cls()));
    const price = Object.assign(new Price('EUR'), { amount: 3, note: 'extra' });

    expect(instanceToPlain(price, { excludeExtraneousValues: true, createInstance })).toEqual({
      amount: 3,
      currency: 'EUR',
    });
    expect(createInstance).toHaveBeenCalledTimes(1);
    // Never the instance being transformed, which holds the extra property.
    expect(createInstance).toHaveBeenCalledWith(Price, {});
  });

  it('gives instanceToPlain an empty source, so that a function that copies its source declares nothing more', () => {
    @Expose()
    class Account {
      id = 0;
      name = '';
    }
    const copying = {
      createInstance: (cls: ClassConstructor<object>, source: object): object => Object.assign(new cls(), source),
    };
    const account = Object.assign(new Account(), { id: 1, name: 'a', passwordHash: 'secret' });
    const other = Object.assign(new Account(), { id: 2, name: 'b' });

    expect(instanceToPlain(account, { excludeExtraneousValues: true, ...copying })).toEqual({ id: 1, name: 'a' });
    // The declared properties are learned once per class: the first instance never decides them for the others.
    expect(instanceToPlain([account, other], { excludeExtraneousValues: true, ...copying })).toEqual([
      { id: 1, name: 'a' },
      { id: 2, name: 'b' },
    ]);
    expect(instanceToPlain([other, account], { excludeExtraneousValues: true, ...copying })).toEqual([
      { id: 2, name: 'b' },
      { id: 1, name: 'a' },
    ]);
  });
});
