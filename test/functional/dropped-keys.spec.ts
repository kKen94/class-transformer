import {
  type ClassConstructor,
  type ClassTransformOptions,
  Discriminator,
  Exclude,
  Expose,
  instanceToPlain,
  plainToInstance,
  plainToInstanceAsync,
  snakeCaseNaming,
  Transform,
  Type,
} from '../../src/index';

// class-validator sees the instance only: with its forbidNonWhitelisted option it reports the keys of the plain object
// that the instance did not take, which plainToInstance records in its shared data (typestack/class-transformer#1862).
// A class has rules here as its decorators give them, and this library needs no copy of class-validator to see them.
const VALIDATION_DATA = Symbol.for('@kken94/class-validator.metadata-storage.v2');

describe('the keys that an instance did not take', () => {
  let validations: Map<unknown, unknown[]>;
  let droppedKeys: WeakMap<object, readonly (readonly string[])[]>;

  /** Gives a class rules of class-validator on some properties, as experimentalDecorators does. */
  function withRules<T extends ClassConstructor<object>>(cls: T, ...properties: string[]): T {
    validations.set(
      cls,
      properties.map(propertyName => ({ propertyName })),
    );
    return cls;
  }

  /** The keys that the instance of a plain object did not take, those of a path joined with dots. */
  function droppedOf(cls: ClassConstructor<object>, plain: object, options?: ClassTransformOptions): string[] {
    return pathsOf(plainToInstance(cls, plain, options));
  }

  function pathsOf(instance: object): string[] {
    return (droppedKeys.get(instance) ?? []).map(keys => keys.join('.'));
  }

  beforeEach(() => {
    validations = new Map();
    droppedKeys = new WeakMap();
    Reflect.set(globalThis, VALIDATION_DATA, { version: 2, validations, droppedKeys });
  });

  afterEach(() => {
    Reflect.deleteProperty(globalThis, VALIDATION_DATA);
  });

  it('are none when each key is that of a property, or is copied for the whitelist to see', () => {
    class User {
      name: string;
    }
    withRules(User, 'name');

    const instance = plainToInstance(User, { name: 'Ana', extra: 1 } as User);

    expect(instance).toEqual({ name: 'Ana', extra: 1 });
    expect(droppedKeys.has(instance)).toBe(false);
  });

  it('are the name in the class of a renamed property, and the name of an @Expose() that is not used', () => {
    class Item {
      @Expose({ name: 'max_items' })
      maxItems: number;

      @Expose({ name: 'secret_code', groups: ['admin'] })
      code: string;
    }
    withRules(Item, 'maxItems', 'code');

    expect(droppedOf(Item, { max_items: 1, maxItems: 2 })).toEqual(['maxItems']);
    expect(droppedOf(Item, { max_items: 1, secret_code: 'a', code: 'b' })).toEqual(['secret_code', 'code']);
    expect(droppedOf(Item, { secret_code: 'a', code: 'b' }, { groups: ['admin'] })).toEqual(['code']);
  });

  it('are the names in the class under a naming policy', () => {
    class Item {
      maxItems: number;

      @Expose({ name: 'ID' })
      id: number;
    }
    withRules(Item, 'maxItems', 'id');

    expect(droppedOf(Item, { max_items: 1, ID: 2 }, { namingPolicy: snakeCaseNaming })).toEqual([]);
    expect(droppedOf(Item, { max_items: 1, ID: 2, maxItems: 3, id: 4 }, { namingPolicy: snakeCaseNaming })).toEqual([
      'maxItems',
      'id',
    ]);
  });

  it('are the excluded properties, those of other groups, and those that a condition leaves out', () => {
    class User {
      name: string;

      @Exclude({ toClassOnly: true })
      isAdmin: boolean;

      @Expose({ groups: ['admin'] })
      role: string;

      @Exclude({ if: ({ value }) => value === 'root' })
      nick: string;

      @Exclude({ toPlainOnly: true })
      password: string;
    }
    withRules(User, 'name');
    const plain = { name: 'Ana', isAdmin: true, role: 'x', nick: 'root', password: 'p' };

    expect(droppedOf(User, plain)).toEqual(['isAdmin', 'role', 'nick']);
    expect(droppedOf(User, { ...plain, nick: 'ana' }, { groups: ['admin'] })).toEqual(['isAdmin']);
  });

  it('are the keys that the strategy, the excluded prefixes and excludeExtraneousValues leave out', () => {
    @Exclude()
    class PublicUser {
      @Expose()
      name: string;

      password: string;
    }
    class User {
      name: string = undefined as unknown as string;
    }
    withRules(PublicUser, 'name');
    withRules(User, 'name');

    expect(droppedOf(PublicUser, { name: 'Ana', password: 'p', extra: 1 })).toEqual(['password', 'extra']);
    expect(droppedOf(User, { name: 'Ana', _id: 1 }, { excludePrefixes: ['_'] })).toEqual(['_id']);
    expect(
      droppedOf(User, { name: 'Ana', extra: 1 }, { excludeExtraneousValues: true, strategy: 'exposeAll' }),
    ).toEqual(['extra']);
  });

  it('are __proto__, the methods and the getters without a setter, at any depth', () => {
    class Tag {
      text: string;
    }
    class User {
      name: string;

      @Type(() => Tag)
      tags: Tag[];

      handler = (): string => 'own';

      get label(): string {
        return this.name;
      }

      get nick(): string {
        return this.name;
      }

      set nick(value: string) {
        this.name = value;
      }

      greet(): string {
        return this.name;
      }
    }
    withRules(User, 'name');
    withRules(Tag, 'text');
    const json = '{"name":"a","label":1,"nick":"b","greet":1,"handler":1,"toString":1,"constructor":1,"__proto__":1}';

    const user = plainToInstance(User, JSON.parse(json) as User);
    const { tags } = plainToInstance(User, { tags: [{ text: 'a' }, JSON.parse('{"text":"b","valueOf":1}')] });

    expect(pathsOf(user)).toEqual(['label', 'greet', 'handler', 'toString', 'constructor', '__proto__']);
    expect(tags.map(pathsOf)).toEqual([[], ['valueOf']]);
  });

  it('are the keys next to those of a path that no property reads', () => {
    class User {
      @Expose({ path: ['address', 'street'] })
      street: string;

      @Expose({ path: ['address', 'geo', 'lat'] })
      latitude: number;

      @Expose({ path: ['profile', 'bio'] })
      bio: string;

      profile: object;
    }
    withRules(User, 'street', 'latitude');

    expect(droppedOf(User, { address: { street: 'a', geo: { lat: 1 } }, street: 'b' })).toEqual(['street']);
    expect(droppedOf(User, { address: { street: 'a', zip: 'z', geo: { lat: 1, lng: 2 } } })).toEqual([
      'address.zip',
      'address.geo.lng',
    ]);
    // A value without the keys of the path holds none of its values.
    expect(droppedOf(User, { address: 'a' })).toEqual(['address']);
    expect(droppedOf(User, { address: { geo: [1] } })).toEqual(['address.geo']);
    expect(droppedOf(User, { address: null })).toEqual([]);
  });

  it('are none of an object that one property takes whole, though another reads inside it', () => {
    class User {
      @Expose()
      address: object;

      @Expose({ path: ['address', 'street'] })
      street: string;
    }
    withRules(User, 'street');

    expect(droppedOf(User, { address: { street: 'a', zip: 'z' } })).toEqual([]);
    expect(droppedOf(User, { address: { street: 'a', zip: 'z' }, street: 'b' })).toEqual(['street']);
  });

  it('are none for the property that names the class', () => {
    @Discriminator({ property: 'kind', subTypes: () => [{ name: 'circle', value: Circle }] })
    abstract class Shape {
      name: string;
    }
    class Circle extends Shape {
      radius: number;
    }
    withRules(Circle, 'radius');

    const circle = plainToInstance(Circle, { kind: 'circle', radius: 1 });

    expect(circle).toEqual({ radius: 1 });
    expect(pathsOf(circle)).toEqual([]);
  });

  it('are none for undefined values, and for a property whose function gives none', () => {
    class User {
      name: string;

      @Exclude()
      password: string;

      @Transform(() => undefined)
      id: number;
    }
    withRules(User, 'name');

    expect(droppedOf(User, { name: 'Ana', password: undefined, id: 1 })).toEqual([]);
  });

  it('are none for the exposed getters of what instanceToPlain wrote', () => {
    class User {
      name = 'Ana';

      @Exclude({ toPlainOnly: true })
      password = 'p';

      @Expose()
      get label(): string {
        return this.name;
      }
    }
    withRules(User, 'name');
    const plain = instanceToPlain(new User());

    expect(plain).toEqual({ name: 'Ana', label: 'Ana' });
    expect(droppedOf(User, plain, { direction: 'output' })).toEqual([]);
    expect(droppedOf(User, plain)).toEqual(['label']);
    expect(droppedOf(User, { ...plain, password: 'p' }, { direction: 'output' })).toEqual(['password']);
  });

  it('are those of the last plain object that filled an instance', () => {
    class User {
      name: string;

      @Exclude()
      password: string;
    }
    withRules(User, 'name');
    const user = new User();
    const options: ClassTransformOptions = { createInstance: () => user };

    expect(droppedOf(User, { name: 'Ana', password: 'p' }, options)).toEqual(['password']);
    expect(droppedOf(User, { name: 'Bob' }, options)).toEqual([]);
  });

  it('are the same in plainToInstanceAsync', async () => {
    class User {
      @Transform(({ value }) => Promise.resolve(value))
      name: string;

      @Exclude()
      password: string;

      @Exclude({ if: ({ value }) => value === 'root' })
      nick: string;
    }
    withRules(User, 'name');
    const plain = { name: 'Ana', password: 'p' };

    expect(pathsOf(await plainToInstanceAsync(User, plain))).toEqual(['password']);
    expect(pathsOf(await plainToInstanceAsync(User, { ...plain, nick: Promise.resolve('root') }))).toEqual([
      'password',
      'nick',
    ]);
    expect(pathsOf(await plainToInstanceAsync(User, { ...plain, nick: Promise.resolve('ana') }))).toEqual(['password']);
  });

  it('are none for a promise on the way of a path, which plainToInstanceAsync awaits', async () => {
    class User {
      @Expose({ path: ['details', 'city'] })
      city: string;
    }
    withRules(User, 'city');

    const user = await plainToInstanceAsync(User, { details: Promise.resolve({ city: 'Rome' }) });

    expect(user.city).toBe('Rome');
    expect(pathsOf(user)).toEqual([]);
  });

  it('are recorded for the classes with rules, their own or inherited, and for plain objects only', () => {
    class Base {
      @Exclude()
      password: string;
    }
    class User extends Base {}
    class Row extends Base {}
    withRules(Base, 'password');

    const row = Object.assign(new Row(), { password: 'p' });

    expect(droppedOf(User, { password: 'p' })).toEqual(['password']);
    expect(droppedOf(User, row)).toEqual([]);
    validations.clear();
    class Other {
      @Exclude()
      password: string;
    }
    expect(droppedOf(Other, { password: 'p' })).toEqual([]);
  });

  it.each<[string, unknown]>([
    ['no class-validator', undefined],
    ['another version of its data', { version: 3, validations: new Map(), droppedKeys: new WeakMap() }],
    ['data without the record', { version: 2, validations: new Map() }],
    ['a value that is no object', 'data'],
  ])('are not looked for with %s', (_name, data) => {
    class User {
      @Exclude()
      password: string;
    }
    Reflect.set(globalThis, VALIDATION_DATA, data);

    expect(plainToInstance(User, { password: 'p' })).toEqual({});
  });

  it('are those that hold null too', () => {
    class User {
      name: string;

      @Exclude()
      role: string;
    }
    withRules(User, 'name');

    expect(droppedOf(User, { name: 'Ana', role: null })).toEqual(['role']);
  });

  it('are none for a null that a condition leaves out, which is no value for the property', () => {
    class Query {
      @Exclude({ if: ({ value }) => value === null || value === 'all' })
      page: number | string | null = 1;
    }
    withRules(Query, 'page');

    expect(droppedOf(Query, { page: null })).toEqual([]);
    expect(droppedOf(Query, { page: 'all' })).toEqual(['page']);
  });

  it('are the properties that the class does not expose, of what instanceToPlain wrote', () => {
    class User {
      name = 'Ana';

      get initial(): string {
        return this.name.charAt(0);
      }
    }
    withRules(User, 'name');

    expect(droppedOf(User, { name: 'Ana', initial: 'A' }, { direction: 'output' })).toEqual(['initial']);
  });

  it('are none for the property that names the class, of a class that exposes only some properties', () => {
    @Discriminator({ property: 'kind', subTypes: () => [{ name: 'circle', value: Circle }] })
    abstract class Shape {}
    @Exclude()
    class Circle extends Shape {
      @Expose()
      radius: number;
    }
    withRules(Circle, 'radius');

    expect(droppedOf(Circle, { kind: 'circle', radius: 1, color: 'red' })).toEqual(['color']);
  });
});
