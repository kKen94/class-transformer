import { Exclude, Expose, instanceToInstance, instanceToPlain, plainToInstance, Type } from '../../src/index';

// `@Expose({ path })` reads a property from an object nested in the plain object, and writes it back there.
describe('the path option of @Expose', () => {
  class Customer {
    fullName: string;
  }

  class Order {
    id: number;

    @Expose({ path: ['customer', 'fullName'] })
    customerName: string;

    @Expose({ path: ['customer', 'contact', 'email'] })
    customerEmail: string;

    @Type(() => Date)
    @Expose({ path: ['dates', 'placed'] })
    placedAt: Date;
  }

  const plainOrder = () => ({
    id: 1,
    customer: { fullName: 'Ada', contact: { email: 'ada@example.com' } },
    dates: { placed: '2026-12-16T10:00:00Z' },
  });

  it('reads the property from the nested plain object, which it does not copy', () => {
    const order = plainToInstance(Order, plainOrder());

    expect(order).toBeInstanceOf(Order);
    expect(order.customerName).toBe('Ada');
    expect(order.customerEmail).toBe('ada@example.com');
    expect(order.placedAt).toEqual(new Date(Date.UTC(2026, 11, 16, 10)));
    expect(Object.hasOwn(order, 'customer')).toBe(false);
    expect(Object.hasOwn(order, 'dates')).toBe(false);
  });

  it('writes the property back at its path, sharing the objects of the paths that start alike', () => {
    const order = plainToInstance(Order, plainOrder());

    expect(instanceToPlain(order)).toEqual({
      id: 1,
      customer: { fullName: 'Ada', contact: { email: 'ada@example.com' } },
      dates: { placed: new Date(Date.UTC(2026, 11, 16, 10)) },
    });
  });

  it('writes the keys of a nested object in the order of the @Expose, whatever the one of the instance', () => {
    class Size {
      @Expose({ path: ['size', 'width'] })
      width = 1;

      @Expose({ path: ['size', 'height'] })
      height = 2;
    }
    const size = Object.assign(Object.create(Size.prototype) as Size, { height: 4, width: 3 });

    expect(JSON.stringify(instanceToPlain(size))).toBe('{"size":{"width":3,"height":4}}');
  });

  it('leaves the property missing when its path is missing or goes through a value that is no plain object', () => {
    class WithDefault {
      @Expose({ path: ['customer', 'fullName'] })
      customerName = 'unknown';
    }

    for (const customer of [undefined, null, 'Ada', 3, ['Ada'], new Date(0), {}, Object.create({ fullName: 'x' })]) {
      expect(plainToInstance(WithDefault, { customer }).customerName).toBe('unknown');
    }
    expect(plainToInstance(WithDefault, {}).customerName).toBe('unknown');
  });

  it('reads the own keys of the objects on the way only', () => {
    class Labels {
      @Expose({ path: ['labels', 'toString'] })
      label: unknown = 'none';
    }

    expect(plainToInstance(Labels, { labels: {} }).label).toBe('none');
    expect(plainToInstance(Labels, { labels: { toString: 'own' } }).label).toBe('own');
  });

  it('transforms a value found at the path, undefined included', () => {
    const withUndefined = plainToInstance(Order, { customer: { fullName: undefined } });

    expect(Object.hasOwn(withUndefined, 'customerName')).toBe(true);
    expect(withUndefined.customerName).toBeUndefined();
  });

  it('copies the first key when a property of the class claims it', () => {
    class Claimed {
      customer: Customer;

      @Expose({ path: ['customer', 'fullName'] })
      customerName: string;
    }
    const claimed = plainToInstance(Claimed, { customer: { fullName: 'Ada' } });

    expect(claimed.customerName).toBe('Ada');
    expect(claimed.customer).toEqual({ fullName: 'Ada' });
  });

  it('gives the value at the path its type, a nested class or an array', () => {
    class Shipment {
      @Type(() => Customer)
      @Expose({ path: ['parties', 'receiver'] })
      receiver: Customer;

      @Type(() => Customer)
      @Expose({ path: ['parties', 'others'] })
      others: Customer[];
    }
    const plain = { parties: { receiver: { fullName: 'Ada' }, others: [{ fullName: 'Bob' }] } };
    const shipment = plainToInstance(Shipment, plain);

    expect(shipment.receiver).toBeInstanceOf(Customer);
    expect(shipment.others[0]).toBeInstanceOf(Customer);
    expect(instanceToPlain(shipment)).toEqual(plain);
  });

  it('leaves the plain object it reads unchanged', () => {
    const plain = Object.freeze({ customer: Object.freeze({ fullName: 'Ada' }) });

    expect(plainToInstance(Order, plain).customerName).toBe('Ada');
    expect(plain).toEqual({ customer: { fullName: 'Ada' } });
  });

  it('writes nothing for an undefined value with exposeUnsetFields false, not even the objects on the way', () => {
    const order = Object.assign(new Order(), { id: 1 });

    expect(instanceToPlain(order, { exposeUnsetFields: false })).toEqual({ id: 1 });
    expect(instanceToPlain(order)).toEqual({
      id: 1,
      customer: { fullName: undefined, contact: { email: undefined } },
      dates: { placed: undefined },
    });
  });

  it('throws a TypeError when a place of the path holds the value of another property', () => {
    class Clash {
      customer = 'Ada';

      @Expose({ path: ['customer', 'fullName'] })
      customerName = 'Bob';
    }
    class SameLeaf {
      @Expose({ path: ['customer', 'fullName'] })
      first = 'Ada';

      @Expose({ path: ['customer', 'fullName'] })
      second = 'Bob';
    }

    expect(() => instanceToPlain(new Clash())).toThrow(
      new TypeError(
        'The properties customer and customerName of Clash take one place in plain objects, customer: give one of ' +
          'them another name or path with @Expose.',
      ),
    );
    expect(() => instanceToPlain(new SameLeaf())).toThrow(
      'The properties first and second of SameLeaf take one place in plain objects, customer.fullName',
    );
  });

  it('writes into the plain object of another property, but never over one of its keys', () => {
    class Merged {
      customer = { id: 1 };

      @Expose({ path: ['customer', 'fullName'] })
      customerName = 'Ada';
    }
    class Overwrite {
      customer = { fullName: 'Bob' };

      @Expose({ path: ['customer', 'fullName'] })
      customerName = 'Ada';
    }

    expect(instanceToPlain(new Merged())).toEqual({ customer: { id: 1, fullName: 'Ada' } });
    expect(() => instanceToPlain(new Overwrite())).toThrow(
      'The properties customer and customerName of Overwrite take one place in plain objects, customer.fullName',
    );
  });

  it('never writes over a method, or a getter without a setter', () => {
    class User {
      firstName = 'Ada';

      @Expose({ path: ['names', 'full'] })
      get fullName(): string {
        return `${this.firstName} Lovelace`;
      }

      @Expose({ path: ['names', 'greeting'] })
      greet(): string {
        return `Hello, ${this.firstName}`;
      }
    }
    const names = { full: 'Ada Lovelace', greeting: 'Hello, Ada' };

    const user = plainToInstance(User, { firstName: 'Ada', names: { full: 'x', greeting: 'y' } });

    expect(user.fullName).toBe(names.full);
    expect(user.greet()).toBe(names.greeting);
    expect(Object.keys(user)).toEqual(['firstName']);
    expect(instanceToPlain(user)).toEqual({ firstName: 'Ada', names });
  });

  it('leaves out a circular reference at a path with enableCircularCheck', () => {
    class Node {
      name = 'a';

      @Expose({ path: ['links', 'self'] })
      self: Node;
    }
    const node = new Node();
    node.self = node;

    expect(instanceToPlain(node, { enableCircularCheck: true })).toEqual({ name: 'a' });
  });

  it('applies groups, versions, the directions and @Exclude as for the other properties', () => {
    class Limited {
      @Expose({ path: ['a', 'grouped'], groups: ['admin'] })
      grouped = 'g';

      @Expose({ path: ['a', 'versioned'], since: 2 })
      versioned = 'v';

      @Expose({ path: ['a', 'outbound'], toPlainOnly: true })
      outbound = 'o';

      @Exclude()
      @Expose({ path: ['a', 'excluded'] })
      excluded = 'e';
    }
    const plain = { a: { grouped: 'G', versioned: 'V', outbound: 'O', excluded: 'E' } };

    expect(instanceToPlain(new Limited())).toEqual({ a: { versioned: 'v', outbound: 'o' } });
    expect(instanceToPlain(new Limited(), { version: 1 })).toEqual({ a: { outbound: 'o' } });
    expect(instanceToPlain(new Limited(), { groups: ['admin'], version: 2 })).toEqual({
      a: { grouped: 'g', versioned: 'v', outbound: 'o' },
    });
    expect(plainToInstance(Limited, plain, { groups: ['admin'], version: 2 })).toEqual(
      Object.assign(new Limited(), { grouped: 'G', versioned: 'V' }),
    );
  });

  it('leaves out a path whose first key has an excluded prefix, transforming to a class', () => {
    class Prefixed {
      @Expose({ path: ['_meta', 'id'] })
      metaId = 0;
    }

    expect(plainToInstance(Prefixed, { _meta: { id: 5 } }, { excludePrefixes: ['_'] }).metaId).toBe(0);
    expect(plainToInstance(Prefixed, { _meta: { id: 5 } }).metaId).toBe(5);
  });

  it('counts the properties at a path as exposed with excludeExtraneousValues', () => {
    const order = plainToInstance(Order, { ...plainOrder(), extra: true }, { excludeExtraneousValues: true });

    expect(order.customerName).toBe('Ada');
    expect(Object.hasOwn(order, 'extra')).toBe(false);
    expect(order.id).toBeUndefined();
  });

  it('keeps the names of the properties in instanceToInstance', () => {
    const order = plainToInstance(Order, plainOrder());
    const copy = instanceToInstance(order);

    expect(copy).toEqual(order);
    expect(copy.customerName).toBe('Ada');
  });

  describe('decoration', () => {
    it('throws a TypeError for a path together with a name', () => {
      expect(() => {
        class Both {
          @Expose({ name: 'full_name', path: ['customer', 'fullName'] })
          customerName: string;
        }
        return Both;
      }).toThrow(new TypeError('@Expose() on customerName takes a name or a path, not both.'));
    });

    it('throws a TypeError for a path of fewer than two keys', () => {
      expect(() => {
        class One {
          @Expose({ path: ['customer'] })
          customer: string;
        }
        return One;
      }).toThrow(
        new TypeError('@Expose() on customer takes a path of two keys or more: give a single key as the name option.'),
      );
    });

    it.each([
      [['customer', ''], '""'],
      [['customer', 1], 'number'],
      [['__proto__', 'polluted'], '"__proto__"'],
      [['customer', 'constructor'], '"constructor"'],
      [['customer', 'prototype'], '"prototype"'],
    ])('throws a TypeError for the path %p', (path, shown) => {
      expect(() => {
        class Wrong {
          @Expose({ path: path as string[] })
          value: string;
        }
        return Wrong;
      }).toThrow(
        new TypeError(
          `@Expose() on value takes a path of non-empty strings other than __proto__, constructor and prototype, not ${shown}.`,
        ),
      );
    });

    it('throws a TypeError for a path on a class', () => {
      expect(() => {
        @Expose({ path: ['customer', 'fullName'] })
        class OnClass {}
        return OnClass;
      }).toThrow(new TypeError('@Expose() on a class takes no path: give it to properties.'));
    });
  });

  it('goes through no array and no instance of a class past the first key, whatever they hold', () => {
    class Place {
      city = 'Rome';
    }
    class Order {
      @Expose({ path: ['places', '0'] })
      first = 'none';

      @Expose({ path: ['place', 'city'] })
      city = 'none';
    }

    const order = plainToInstance(Order, { places: ['Rome'], place: new Place() });

    expect(order).toMatchObject({ first: 'none', city: 'none' });
  });

  it('reads the plain objects that an instance of a class holds', () => {
    class Row {
      customer = { fullName: 'Ada' };
    }

    expect(plainToInstance(Order, new Row()).customerName).toBe('Ada');
  });

  it('writes properties that can be changed and deleted, as JSON.parse does', () => {
    const plain = instanceToPlain(plainToInstance(Order, plainOrder()));

    expect(Object.getOwnPropertyDescriptor(plain, 'customer')).toMatchObject({ writable: true, configurable: true });
  });
});
