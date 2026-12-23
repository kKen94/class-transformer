import {
  defaultMetadataStorage,
  Exclude,
  Expose,
  instanceToInstance,
  instanceToPlain,
  plainToInstance,
  snakeCaseNaming,
  TransformationType,
} from '../../src/index';
import type { AnyClass, ClassConstructor } from '../../src/index';
import { filledInstance, plainPlaceCases, UNSET, valueOf } from './plain-place-cases';

const { PLAIN_TO_CLASS, CLASS_TO_PLAIN, CLASS_TO_CLASS } = TransformationType;

/** Reads the value at the keys of a place. */
function valueAt(object: unknown, path: readonly string[]): unknown {
  return path.reduce<unknown>((value, key) => (value as Record<string, unknown> | undefined)?.[key], object);
}

/** The places that the properties of a class have in any direction, with the options of any of its cases. */
function placesOf(cls: ClassConstructor<object>): (readonly string[])[] {
  return Object.keys(filledInstance(cls)).flatMap(property =>
    plainPlaceCases
      .filter(([, caseClass]) => caseClass === cls)
      .flatMap(([, , options]) =>
        [PLAIN_TO_CLASS, CLASS_TO_PLAIN, CLASS_TO_CLASS].map(
          type => defaultMetadataStorage.findPlainPlace(cls, property, type, options)?.path ?? [property],
        ),
      ),
  );
}

/** A plain object that holds at each place given the keys that lead to it, joined with dots. */
function objectWith(places: (readonly string[])[]): object {
  const object = {};
  for (const path of places) {
    let holder: Record<string, unknown> = object;
    for (const key of path.slice(0, -1)) holder = (holder[key] ??= {}) as Record<string, unknown>;
    holder[String(path.at(-1))] = path.join('.');
  }
  return object;
}

/** The values of an object and of the objects it holds, each once. */
function leavesOf(object: object): Set<unknown> {
  return new Set(
    Object.values(object).flatMap((value: unknown) =>
      typeof value === 'object' && value !== null ? [...leavesOf(value)] : [value],
    ),
  );
}

// Libraries that describe or check the same plain objects as the transformations, such as the JSON Schema generator of
// @kken94/class-validator, ask where each property is instead of reading the decorators.
describe('findPlainPlace', () => {
  describe('answers what the transformations do', () => {
    it.each(plainPlaceCases)(
      '%s: instanceToPlain writes each property at its place, and no other',
      (_, cls, options) => {
        const instance = filledInstance(cls);
        const plain = instanceToPlain(instance, options);

        const written = Object.keys(instance).flatMap(property => {
          const place = defaultMetadataStorage.findPlainPlace(cls, property, CLASS_TO_PLAIN, options);
          return place === undefined ? [] : [{ property, value: valueAt(plain, place.path) }];
        });
        expect(written).toEqual(written.map(({ property }) => ({ property, value: valueOf(property) })));
        expect(leavesOf(plain)).toEqual(new Set(written.map(({ value }) => value)));
      },
    );

    it.each(plainPlaceCases)(
      '%s: plainToInstance reads each property at its place, and no other',
      (_, cls, options) => {
        const result = plainToInstance(cls, objectWith(placesOf(cls)), options) as Record<string, unknown>;

        for (const property of Object.keys(filledInstance(cls))) {
          const place = defaultMetadataStorage.findPlainPlace(cls, property, PLAIN_TO_CLASS, options);
          expect([property, result[property]]).toEqual([property, place?.path.join('.') ?? UNSET]);
        }
      },
    );

    it.each(plainPlaceCases)('%s: instanceToInstance keeps each property that has a place', (_, cls, options) => {
      const instance = filledInstance(cls);
      const copy = instanceToInstance(instance, options);

      for (const property of Object.keys(instance)) {
        const place = defaultMetadataStorage.findPlainPlace(cls, property, CLASS_TO_CLASS, options);
        expect(place).toEqual(place && { path: [property] });
        expect([property, copy[property]]).toEqual([property, place === undefined ? UNSET : valueOf(property)]);
      }
    });
  });

  it('answers a property that no decorator names as one that the instances have', () => {
    class User {
      @Expose({ name: 'full_name' })
      name: string;
    }
    @Exclude()
    class Account {}

    expect(defaultMetadataStorage.findPlainPlace(User, 'nickName', PLAIN_TO_CLASS)).toEqual({ path: ['nickName'] });
    expect(
      defaultMetadataStorage.findPlainPlace(User, 'nickName', PLAIN_TO_CLASS, { namingPolicy: snakeCaseNaming }),
    ).toEqual({ path: ['nick_name'] });
    // plainToInstance gives that key to the property that @Expose names so, and to no property of that name.
    expect(defaultMetadataStorage.findPlainPlace(User, 'full_name', PLAIN_TO_CLASS)).toBeUndefined();
    expect(defaultMetadataStorage.findPlainPlace(User, 'full_name', CLASS_TO_PLAIN)).toEqual({ path: ['full_name'] });
    expect(defaultMetadataStorage.findPlainPlace(Account, 'login', PLAIN_TO_CLASS)).toBeUndefined();
  });

  it('gives the places of instanceToPlain to plainToInstance with direction output', () => {
    class User {
      @Expose({ name: 'user_name', toClassOnly: true })
      @Expose({ name: 'userName', toPlainOnly: true })
      name: string;
    }
    const placeOf = (type: TransformationType, direction?: 'input' | 'output') =>
      defaultMetadataStorage.findPlainPlace(User, 'name', type, direction && { direction })?.path;

    expect(placeOf(PLAIN_TO_CLASS)).toEqual(['user_name']);
    expect(placeOf(PLAIN_TO_CLASS, 'input')).toEqual(['user_name']);
    expect(placeOf(PLAIN_TO_CLASS, 'output')).toEqual(['userName']);
    expect(placeOf(CLASS_TO_PLAIN, 'output')).toEqual(['userName']);
    expect(placeOf(CLASS_TO_CLASS, 'output')).toEqual(['name']);
  });

  it('throws the TypeError of the transformations when two properties have one plain name', () => {
    class User {
      @Expose()
      userName: string;

      @Expose({ name: 'user_name' })
      login: string;
    }
    const options = { namingPolicy: snakeCaseNaming };
    const clash = new TypeError(
      'The properties userName and login of User take one place in plain objects, user_name: give one of them another ' +
        'name or path with @Expose.',
    );

    for (const type of [PLAIN_TO_CLASS, CLASS_TO_PLAIN]) {
      expect(() => defaultMetadataStorage.findPlainPlace(User, 'userName', type, options)).toThrow(clash);
    }
    expect(() => plainToInstance(User, {}, options)).toThrow(clash);
    expect(() => instanceToPlain(Object.assign(new User(), { userName: '', login: '' }), options)).toThrow(clash);
    // A field without a decorator is known once the caller asks about it.
    class Account {
      @Expose({ name: 'full_name' })
      name: string;
    }
    expect(defaultMetadataStorage.findPlainPlace(Account, 'name', CLASS_TO_PLAIN, options)?.path).toEqual([
      'full_name',
    ]);
    expect(() => defaultMetadataStorage.findPlainPlace(Account, 'fullName', CLASS_TO_PLAIN, options)).toThrow(
      TypeError,
    );
  });

  it('accepts targets that are not classes', () => {
    const schema = 'UserSchema' as unknown as AnyClass;

    expect(defaultMetadataStorage.findPlainPlace(schema, 'albums', PLAIN_TO_CLASS)).toEqual({ path: ['albums'] });
    expect(defaultMetadataStorage.getExposedMetadatas(schema)).toEqual([]);
  });

  it('gives a place of its own to each caller', () => {
    class User {
      @Expose({ path: ['address', 'city'] })
      city: string;
    }
    const placeOf = () => defaultMetadataStorage.findPlainPlace(User, 'city', PLAIN_TO_CLASS)?.path as string[];

    placeOf().push('changed');

    expect(placeOf()).toEqual(['address', 'city']);
    expect(plainToInstance(User, { address: { city: 'Dushanbe' } }).city).toBe('Dushanbe');
  });
});

describe('getExposedMetadatas', () => {
  class Person {
    @Expose({ name: 'nom', groups: ['fr'] })
    @Expose({ name: 'name' })
    name: string;

    @Expose({ toPlainOnly: true })
    age: number;
  }

  @Expose()
  class User extends Person {
    @Expose({ path: ['address', 'city'], since: 2 })
    city: string;

    @Expose({ name: 'full_name' })
    override name = '';

    @Exclude()
    password: string;
  }

  it('gives every @Expose of the properties, whatever its direction, groups and versions, the ancestors first', () => {
    expect(defaultMetadataStorage.getExposedMetadatas(User)).toEqual([
      { target: Person, propertyName: 'name', options: { name: 'name' } },
      { target: Person, propertyName: 'name', options: { name: 'nom', groups: ['fr'] } },
      { target: Person, propertyName: 'age', options: { toPlainOnly: true } },
      { target: User, propertyName: 'city', options: { path: ['address', 'city'], since: 2 } },
      { target: User, propertyName: 'name', options: { name: 'full_name' } },
    ]);
  });

  it('gives copies: changing them changes no metadata', () => {
    for (const expose of defaultMetadataStorage.getExposedMetadatas(User)) {
      expose.options.groups?.push('en');
      (expose.options.path as string[] | undefined)?.push('zip');
      expose.options.name = 'changed';
      expose.propertyName = 'changed';
    }

    expect(defaultMetadataStorage.getExposedMetadatas(User).map(({ options }) => options)).toEqual([
      { name: 'name' },
      { name: 'nom', groups: ['fr'] },
      { toPlainOnly: true },
      { path: ['address', 'city'], since: 2 },
      { name: 'full_name' },
    ]);
  });
});

describe('the storage', () => {
  it('has no methods but the two lookups and clear()', () => {
    const methods = Object.getOwnPropertyNames(Object.getPrototypeOf(defaultMetadataStorage));

    expect(methods).toEqual(['constructor', 'findPlainPlace', 'getExposedMetadatas', 'clear']);
  });
});
