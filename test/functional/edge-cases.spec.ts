import 'reflect-metadata';
import {
  Exclude,
  Expose,
  instanceToInstance,
  instanceToPlain,
  plainToInstance,
  Transform,
  Type,
} from '../../src/index';

describe('edge cases', () => {
  abstract class Animal {
    kind: string;
    name: string;
  }

  class Dog extends Animal {}

  class Cat extends Animal {}

  class Bird extends Animal {}

  const discriminator = {
    property: 'kind',
    subTypes: [
      { name: 'dog', value: Dog },
      { name: 'cat', value: Cat },
    ],
  };

  class Zoo {
    @Type(() => Animal, { discriminator, keepDiscriminatorProperty: true })
    animals: (Animal | null)[];

    @Type(() => Animal, { discriminator, keepDiscriminatorProperty: true })
    star: Animal | null;
  }

  it('keeps null elements of an array with a discriminator', () => {
    const zoo = plainToInstance(Zoo, { animals: [{ kind: 'dog', name: 'Rex' }, null], star: null });
    expect(zoo.animals[0]).toBeInstanceOf(Dog);
    expect(zoo.animals[1]).toBeNull();
    expect(zoo.star).toBeNull();

    const copy = instanceToInstance(zoo);
    expect(copy.animals[0]).toBeInstanceOf(Dog);
    expect(copy.animals[1]).toBeNull();
    expect(copy.star).toBeNull();

    expect(instanceToPlain(zoo)).toEqual({ animals: [{ kind: 'dog', name: 'Rex' }, null], star: null });
  });

  it('names the discriminator when an instance has no subtype', () => {
    const zoo = new Zoo();
    zoo.star = Object.assign(new Bird(), { name: 'Tweety' });
    expect(() => instanceToPlain(zoo)).toThrow(
      'The discriminator "kind" of Zoo.star has no subtype for the class Bird:',
    );

    zoo.star = null;
    zoo.animals = [Object.assign(new Bird(), { name: 'Tweety' })];
    expect(() => instanceToPlain(zoo)).toThrow(
      'The discriminator "kind" of Zoo.animals has no subtype for the class Bird:',
    );
  });

  it('transforms plain objects that have a property named constructor, and keeps it as data', () => {
    class Box {
      content: Record<string, unknown>;
    }

    expect(instanceToPlain({ constructor: 'text', size: 1 })).toEqual({ constructor: 'text', size: 1 });
    expect(instanceToInstance({ constructor: 'text', size: 1 })).toEqual({ constructor: 'text', size: 1 });
    expect(plainToInstance(Box, { content: { constructor: 'text', size: 1 } }).content).toEqual({
      constructor: 'text',
      size: 1,
    });
  });

  it('chooses the keys of an object without a prototype by the excluded prefixes, and never by the strategy', () => {
    const data = Object.assign(Object.create(null) as object, { id: 1, _rev: 2 });

    expect(instanceToPlain(data)).toEqual({ id: 1, _rev: 2 });
    expect(instanceToPlain(data, { excludePrefixes: ['_'] })).toEqual({ id: 1 });
    expect(instanceToPlain(data, { strategy: 'excludeAll' })).toEqual({ id: 1, _rev: 2 });
  });

  // The class of an object is the one of its prototype: data under the name constructor, which JSON can give an
  // instance, never changes it.
  it('keeps the class of an instance that holds a property named constructor, with its decorators', () => {
    class Account {
      name: string;

      @Exclude()
      password: string;
    }
    const json = '{"name":"Ada","password":"secret","constructor":{"id":1}}';
    const account = Object.assign(new Account(), JSON.parse(json) as object);

    const copy = instanceToInstance(account);

    expect(copy).toBeInstanceOf(Account);
    expect(copy.name).toBe('Ada');
    expect(copy.password).toBeUndefined();
    expect(instanceToPlain(account)).toEqual({ name: 'Ada', constructor: { id: 1 } });
  });

  it('names the subtype of an instance that holds a property named constructor', () => {
    const zoo = new Zoo();
    zoo.star = Object.assign(new Dog(), JSON.parse('{"name":"Rex","constructor":"data"}') as object);
    zoo.animals = [];

    expect(instanceToPlain(zoo)).toEqual({ animals: [], star: { kind: 'dog', name: 'Rex', constructor: 'data' } });
  });

  it('reads a getter once per transformation', () => {
    class Counter {
      reads = 0;

      @Expose()
      get value(): number {
        this.reads++;
        return 42;
      }
    }

    const counter = new Counter();
    expect(instanceToPlain(counter)).toEqual({ reads: 0, value: 42 });
    expect(counter.reads).toBe(1);
  });

  it('types the result of an array as an array', () => {
    class User {
      name: string;
    }

    const plainUsers: Record<string, any>[] = instanceToPlain([Object.assign(new User(), { name: 'Umed' })]);
    expect(plainUsers).toEqual([{ name: 'Umed' }]);
  });

  it('rejects the promise of a property when its value cannot be transformed', async () => {
    class Item {
      @Transform(
        () => {
          throw new Error('cannot transform');
        },
        { toPlainOnly: true },
      )
      name: string;
    }

    class Order {
      @Type(() => Item)
      item: Promise<Item>;

      @Type(() => Item)
      missing: Promise<Item>;
    }

    const order = new Order();
    order.item = Promise.resolve(Object.assign(new Item(), { name: 'pen' }));
    order.missing = Promise.reject(new Error('not found'));
    const plainOrder = instanceToPlain(order);
    await expect(plainOrder.item).rejects.toThrow('cannot transform');
    await expect(plainOrder.missing).rejects.toThrow('not found');
  });
});
