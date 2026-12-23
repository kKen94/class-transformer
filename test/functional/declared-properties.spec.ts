import { Exclude, Expose, instanceToInstance, instanceToPlain, plainToInstance, Type } from '../../src/index';

// With @Expose() on the class, or the 'exposeAll' strategy given in the options, excludeExtraneousValues keeps the
// properties that the class declares, decorated or not: those that a new instance has.
describe('excludeExtraneousValues and the declared properties', () => {
  class Address {
    city = '';
  }

  @Expose()
  class User {
    id: number;
    name = '';

    @Exclude()
    password: string;

    @Expose({ name: 'mail' })
    email: string;

    @Expose({ groups: ['admin'] })
    role: string;

    @Expose({ since: 2 })
    nickname: string;

    @Type(() => Address)
    address: Address;

    get label(): string {
      return `${String(this.id)} ${this.name}`;
    }
  }

  const plainUser = () => ({
    id: 1,
    name: 'Ada',
    password: 'secret',
    mail: 'ada@example.com',
    role: 'admin',
    nickname: 'ace',
    address: { city: 'Rome', zip: '00100' },
    extra: true,
  });
  const options = { excludeExtraneousValues: true };

  it('keeps the declared properties and drops the others, transforming to a class', () => {
    const user = plainToInstance(User, plainUser(), options);

    expect(user).toBeInstanceOf(User);
    expect(user.id).toBe(1);
    expect(user.name).toBe('Ada');
    expect(user.email).toBe('ada@example.com');
    expect(user.nickname).toBe('ace');
    expect(user.password).toBeUndefined();
    expect(user.role).toBeUndefined();
    expect(Object.hasOwn(user, 'extra')).toBe(false);
    // Address has no @Expose() of its own: it keeps only its exposed properties, none.
    expect(user.address).toEqual(new Address());
  });

  it('keeps the declared properties and drops the others, transforming to a plain object', () => {
    const user = Object.assign(plainToInstance(User, plainUser()), { extra: true });

    expect(instanceToPlain(user, options)).toEqual({
      id: 1,
      name: 'Ada',
      mail: 'ada@example.com',
      nickname: 'ace',
      address: {},
    });
  });

  it('keeps the declared properties and drops the others, copying an instance', () => {
    const user = Object.assign(plainToInstance(User, plainUser()), { extra: true });
    const copy = instanceToInstance(user, options);

    expect(copy).toBeInstanceOf(User);
    expect(copy.id).toBe(1);
    expect(copy.name).toBe('Ada');
    expect(copy.password).toBeUndefined();
    expect(Object.hasOwn(copy, 'extra')).toBe(false);
  });

  it('applies groups and versions to the declared properties as to the others', () => {
    const user = plainToInstance(User, plainUser(), { ...options, groups: ['admin'], version: 1 });

    expect(user.role).toBe('admin');
    expect(user.nickname).toBeUndefined();
  });

  it('keeps them with the exposeAll strategy given in the options, for a class without @Expose()', () => {
    class Point {
      x = 0;
      y = 0;
    }
    const point = plainToInstance(Point, { x: 1, y: 2, z: 3 }, { ...options, strategy: 'exposeAll' });

    expect(point).toEqual(Object.assign(new Point(), { x: 1, y: 2 }));
    expect(Object.hasOwn(point, 'z')).toBe(false);
  });

  it('keeps only the exposed properties without @Expose() on the class and without the strategy', () => {
    class Point {
      @Expose()
      x = 0;

      y = 0;
    }

    expect(plainToInstance(Point, { x: 1, y: 2 }, options)).toEqual(Object.assign(new Point(), { x: 1 }));
    expect(instanceToPlain(Object.assign(new Point(), { x: 1, y: 2 }), options)).toEqual({ x: 1 });
  });

  it('counts the properties that the constructor sets, and never a property that instances lack', () => {
    @Expose()
    class Counter {
      declare missing: string;
      readonly createdBy: string;

      constructor() {
        this.createdBy = 'system';
      }
    }
    const counter = plainToInstance(Counter, { createdBy: 'ada', missing: 'x' }, options);

    expect(counter.createdBy).toBe('ada');
    expect(Object.hasOwn(counter, 'missing')).toBe(false);
    expect(instanceToPlain(Object.assign(new Counter(), { missing: 'x' }), options)).toEqual({ createdBy: 'system' });
  });

  it('makes one instance of each class per transformation to find its declared properties', () => {
    let made = 0;
    @Expose()
    class Counted {
      value = 0;

      constructor() {
        made++;
      }
    }
    const items = [new Counted(), new Counted(), new Counted()];
    made = 0;

    expect(instanceToPlain(items, options)).toEqual([{ value: 0 }, { value: 0 }, { value: 0 }]);
    expect(made).toBe(1);
  });

  it('lets an error of createInstance through, transforming to a plain object', () => {
    @Expose()
    class Built {
      value = 0;
    }
    const createInstance = (): object => {
      throw new Error('cannot build');
    };

    expect(() => instanceToPlain(new Built(), { ...options, createInstance })).toThrow('cannot build');
  });

  it('keeps nothing but the exposed properties of a class whose constructor fails without arguments', () => {
    @Expose()
    class Strict {
      @Expose()
      id = 0;

      name = '';

      constructor(name: string) {
        if (typeof name !== 'string') throw new TypeError('Strict needs a name.');
        this.name = name;
      }
    }

    expect(instanceToPlain(new Strict('ada'), options)).toEqual({ id: 0 });
  });
});

it('the declared properties of an object are those of its own instance, which createInstance may make otherwise', () => {
  class Item {}
  const plain = [
    { kind: 'book', pages: 1, legs: 1 },
    { kind: 'chair', pages: 2, legs: 2 },
  ];

  const items = plainToInstance(Item, plain, {
    excludeExtraneousValues: true,
    strategy: 'exposeAll',
    createInstance: (cls, source) =>
      Object.assign(new cls(), (source as { kind: string }).kind === 'book' ? { pages: 0 } : { legs: 0 }),
  });

  expect(items.map(item => ({ ...item }))).toEqual([{ pages: 1 }, { legs: 2 }]);
});
