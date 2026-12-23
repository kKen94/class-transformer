import {
  defaultMetadataStorage,
  Discriminator,
  Exclude,
  Expose,
  instanceToInstance,
  instanceToPlain,
  plainToInstance,
  snakeCaseNaming,
  Transform,
  TransformationType,
  Type,
} from '../../src/index';
import type {
  AnyClass,
  ClassConstructor,
  ClassTransformOptions,
  DeclaredType,
  DiscriminatorSubType,
  TypeFunction,
  TypeHelpOptions,
} from '../../src/index';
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
        expect(place?.path).toEqual(place && [property]);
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

    const asItIs = { conditional: false, transformed: false };

    expect(defaultMetadataStorage.findPlainPlace(User, 'nickName', PLAIN_TO_CLASS)).toEqual({
      path: ['nickName'],
      ...asItIs,
    });
    expect(
      defaultMetadataStorage.findPlainPlace(User, 'nickName', PLAIN_TO_CLASS, { namingPolicy: snakeCaseNaming }),
    ).toEqual({ path: ['nick_name'], ...asItIs });
    // plainToInstance gives that key to the property that @Expose names so, and to no property of that name.
    expect(defaultMetadataStorage.findPlainPlace(User, 'full_name', PLAIN_TO_CLASS)).toBeUndefined();
    expect(defaultMetadataStorage.findPlainPlace(User, 'full_name', CLASS_TO_PLAIN)).toEqual({
      path: ['full_name'],
      ...asItIs,
    });
    expect(defaultMetadataStorage.findPlainPlace(Account, 'login', PLAIN_TO_CLASS)).toBeUndefined();
  });

  it('tells the properties whose value a function of @Transform makes, where it applies', () => {
    class Post {
      title: string;

      @Expose({ name: 'written_by' })
      @Transform(({ value }) => String(value), { toClassOnly: true })
      author: string;

      @Transform(({ value }) => String(value), { groups: ['admin'], since: 2 })
      id: string;
    }
    class Page extends Post {}
    const isTransformed = (property: string, type: TransformationType, options?: ClassTransformOptions) =>
      defaultMetadataStorage.findPlainPlace(Page, property, type, options)?.transformed;

    expect(isTransformed('title', PLAIN_TO_CLASS)).toBe(false);
    expect(isTransformed('author', PLAIN_TO_CLASS)).toBe(true);
    expect(isTransformed('author', PLAIN_TO_CLASS, { direction: 'output' })).toBe(true);
    expect(isTransformed('author', CLASS_TO_PLAIN)).toBe(false);
    expect(isTransformed('author', PLAIN_TO_CLASS, { ignoreDecorators: true })).toBe(false);
    expect(isTransformed('id', CLASS_TO_PLAIN, { groups: ['admin'], version: 2 })).toBe(true);
    expect(isTransformed('id', CLASS_TO_PLAIN, { groups: ['admin'], version: 1 })).toBe(false);
    expect(isTransformed('id', CLASS_TO_PLAIN)).toBe(false);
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

    expect(defaultMetadataStorage.findPlainPlace(schema, 'albums', PLAIN_TO_CLASS)).toEqual({
      path: ['albums'],
      conditional: false,
      transformed: false,
    });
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

describe('findDeclaredType', () => {
  class Photo {}
  class Text {}
  class Image {}
  const isImage = (value: unknown): boolean => typeof value === 'object' && value !== null && 'url' in value;

  it.each<[string, TypeFunction, DeclaredType['type']]>([
    ['() => Photo', () => Photo, Photo],
    ['() => Number', () => Number, Number],
    ['() => BigInt', () => BigInt, BigInt],
    ['type => Photo', type => (type.property === '' ? Text : Photo), Photo],
    ['type => Buffer', () => Buffer, Buffer],
    ['({ property }) => Photo', ({ property }) => (property === 'item' ? Photo : Text), Photo],
    ['({ value }) => ...', ({ value }) => (isImage(value) ? Image : Text), undefined],
    [
      'options => options.value.kind',
      options => ((options.value as Image & { kind: 1 }).kind ? Image : Text),
      undefined,
    ],
    ['(options = {}) => options.value', (options = {} as TypeHelpOptions) => (options.value ? Image : Text), undefined],
    ['({ ...rest }) => rest.object', ({ ...rest }) => (rest.object.x ? Image : Text), undefined],
    ['(...all) => all[0].object.x', (...all) => (all[0].object.x ? Image : Text), undefined],
    ['({ newObject }) => ...', ({ newObject }) => (newObject === undefined ? Image : Text), undefined],
    ['({ context }) => ...', ({ context }) => (context === undefined ? Image : Text), undefined],
    ['({ ...rest }) => rest.context', ({ ...rest }) => (rest.context === undefined ? Image : Text), undefined],
    [
      'a function that throws',
      () => {
        throw new Error('A cycle.');
      },
      undefined,
    ],
    ['() => undefined', () => undefined as never, undefined],
    ['() => "Photo"', () => 'Photo' as never, undefined],
  ])('gives the class that %s names whatever it receives', (_form, typeFunction, type) => {
    class Holder {
      @Type(typeFunction)
      item: unknown;
    }
    class Child extends Holder {}

    expect(defaultMetadataStorage.findDeclaredType(Holder, 'item')).toEqual({ type, collection: undefined });
    expect(defaultMetadataStorage.findDeclaredType(Child, 'item')).toEqual({ type, collection: undefined });
  });

  it('gives the collection option, and nothing for a property without @Type', () => {
    class Photos extends Array<Photo> {}
    class Album {
      @Type(() => Photo, { collection: Object })
      record: Record<string, Photo>;

      @Type(() => Photo, { collection: Map })
      map: Map<string, Photo>;

      @Type(() => Photo, { collection: Photos })
      list: Photos;

      @Expose()
      name: string;
    }
    const collectionOf = (property: string): unknown =>
      defaultMetadataStorage.findDeclaredType(Album, property)?.collection;

    expect(['record', 'map', 'list'].map(collectionOf)).toEqual([Object, Map, Photos]);
    expect(defaultMetadataStorage.findDeclaredType(Album, 'name')).toBeUndefined();
    expect(defaultMetadataStorage.findDeclaredType(Album, 'constructor')).toBeUndefined();
    expect(defaultMetadataStorage.findDeclaredType(undefined as unknown as AnyClass, 'name')).toBeUndefined();
  });
});

describe('findDiscriminator', () => {
  const subTypes = (): DiscriminatorSubType[] => [
    { name: 'dog', value: Dog },
    { name: 'puppy', value: Puppy },
    { name: 2, value: Cat },
  ];

  @Discriminator({ property: 'type', subTypes, fallback: () => Stray, keepDiscriminatorProperty: true })
  class Animal {}
  class Dog extends Animal {}
  class Puppy extends Dog {}
  class Cat extends Animal {}
  class Stray extends Cat {}
  class Wolf extends Animal {}

  it('gives that of the class or of the ancestor that has it, with what plainToInstance accepts for the class', () => {
    const [dog, puppy, cat] = subTypes();
    const common = { property: 'type', keepDiscriminatorProperty: true };

    expect(defaultMetadataStorage.findDiscriminator(Animal)).toEqual({
      ...common,
      subTypes: [dog, puppy, cat],
      fallback: Stray,
    });
    expect(defaultMetadataStorage.findDiscriminator(Dog)).toEqual({
      ...common,
      subTypes: [dog, puppy],
      fallback: undefined,
    });
    expect(defaultMetadataStorage.findDiscriminator(Cat)).toEqual({ ...common, subTypes: [cat], fallback: Stray });
    // An empty list without a fallback: plainToInstance throws a TypeError for the class.
    expect(defaultMetadataStorage.findDiscriminator(Wolf)).toEqual({ ...common, subTypes: [], fallback: undefined });
    expect(() => plainToInstance(Wolf, {})).toThrow(TypeError);
    expect(defaultMetadataStorage.findDiscriminator(class Plant {})).toBeUndefined();
    expect(defaultMetadataStorage.findDiscriminator(BigInt)).toBeUndefined();
    expect(defaultMetadataStorage.findDiscriminator(undefined as unknown as AnyClass)).toBeUndefined();
  });

  it('gives that of the @Type of a property, without a call to the type function', () => {
    const typeFunction = jest.fn(() => Animal);
    const discriminator = { property: 'kind', subTypes };
    class Zoo {
      @Type(typeFunction, { discriminator })
      left: Animal;

      @Type(typeFunction, { discriminator, keepDiscriminatorProperty: true })
      kept: Animal;

      @Type(() => Animal)
      ofClass: Animal;

      name: string;
    }
    class Child extends Zoo {}
    const resolved = { property: 'kind', subTypes: subTypes(), fallback: undefined };

    expect(defaultMetadataStorage.findDiscriminator(Zoo, 'left')).toEqual({
      ...resolved,
      keepDiscriminatorProperty: false,
    });
    expect(defaultMetadataStorage.findDiscriminator(Child, 'kept')).toEqual({
      ...resolved,
      keepDiscriminatorProperty: true,
    });
    expect(typeFunction).not.toHaveBeenCalled();
    // A reader then asks for the class that the @Type names.
    expect(defaultMetadataStorage.findDiscriminator(Zoo, 'ofClass')).toBeUndefined();
    expect(defaultMetadataStorage.findDiscriminator(Zoo, 'name')).toBeUndefined();
    expect(defaultMetadataStorage.findDiscriminator(Zoo, 'toString')).toBeUndefined();
  });

  it('calls the functions of a discriminator once, for the transformations too', () => {
    const list = jest.fn(() => [{ name: 'circle', value: Circle }]);
    const fallback = jest.fn(() => Circle);
    @Discriminator({ property: 'kind', subTypes: list, fallback })
    class Shape {}
    class Circle extends Shape {}

    defaultMetadataStorage.findDiscriminator(Shape);
    defaultMetadataStorage.findDiscriminator(Circle);
    plainToInstance(Shape, { kind: 'circle' });

    expect(list).toHaveBeenCalledTimes(1);
    expect(fallback).toHaveBeenCalledTimes(1);
  });

  it('gives copies: changing them changes no metadata', () => {
    const found = defaultMetadataStorage.findDiscriminator(Animal);
    const list = found?.subTypes as DiscriminatorSubType[];
    (list[0] as DiscriminatorSubType).name = 'changed';
    list.length = 1;

    expect(defaultMetadataStorage.findDiscriminator(Animal)?.subTypes).toEqual(subTypes());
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
  it('has no methods but the four lookups and clear()', () => {
    const methods = Object.getOwnPropertyNames(Object.getPrototypeOf(defaultMetadataStorage));

    expect(methods).toEqual([
      'constructor',
      'findPlainPlace',
      'findDeclaredType',
      'findDiscriminator',
      'getExposedMetadatas',
      'clear',
    ]);
  });
});
