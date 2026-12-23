import {
  type AnyClass,
  type ClassConstructor,
  type ClassTransformOptions,
  defaultMetadataStorage,
  Discriminator,
  type DiscriminatorDescriptor,
  DiscriminatorError,
  type DiscriminatorOptions,
  type DiscriminatorSubType,
  Expose,
  instanceToInstance,
  instanceToPlain,
  plainToInstance,
  plainToInstanceAsync,
  snakeCaseNaming,
  Type,
} from '../../src/index';

/** Makes an instance with the properties given, which its class declares without values. */
function make<T extends object>(cls: new () => T, properties: object = {}): T {
  return Object.assign(new cls(), properties);
}

@Discriminator({
  property: 'type',
  subTypes: () => [
    { name: 'dog', value: Dog },
    { name: 'cat', value: Cat },
  ],
})
abstract class Animal {
  name: string;
}

class Dog extends Animal {
  barks: boolean;
}

/** Not listed, below one that is. */
class Puppy extends Dog {
  weeks: number;
}

class Cat extends Animal {
  lives: number;
}

/** Not listed. */
class Wolf extends Animal {}

type ToInstance = <T>(cls: AnyClass<T>, plain: object, options?: ClassTransformOptions) => Promise<T>;

// The error of a sync transformation rejects the promise too, for one set of tests to check both.
const transformations: [string, ToInstance][] = [
  [
    'plainToInstance',
    <T>(cls: AnyClass<T>, plain: object, options?: ClassTransformOptions) =>
      Promise.resolve().then(() => plainToInstance<T, object>(cls, plain, options)),
  ],
  [
    'plainToInstanceAsync',
    <T>(cls: AnyClass<T>, plain: object, options?: ClassTransformOptions) =>
      plainToInstanceAsync<T, object>(cls, plain, options),
  ],
];

describe.each(transformations)('%s and @Discriminator() on a class', (_name, run) => {
  it('makes an instance of the subclass that the name gives, of a value and of a list', async () => {
    expect(await run(Animal, { type: 'dog', name: 'Rex', barks: true })).toStrictEqual(
      make(Dog, { name: 'Rex', barks: true }),
    );
    expect(await run(Animal, [{ type: 'cat', lives: 9 }, { type: 'dog' }])).toStrictEqual([
      make(Cat, { lives: 9 }),
      new Dog(),
    ]);
  });

  it('does so wherever the class is the type of a value', async () => {
    class Zoo {
      @Type(() => Animal)
      main: Animal;

      @Type(() => Animal)
      list: Animal[][];

      @Type(() => Animal, { collection: Set })
      set: Set<Animal>;

      @Type(() => Animal, { collection: Map })
      map: Map<string, Animal>;

      @Type(() => Animal, { collection: Object })
      record: Record<string, Animal>;

      @Type(({ value }) => (value instanceof Date ? Date : Animal))
      chosen: Animal;

      mapped: Animal;
    }
    const dog = { type: 'dog', name: 'Rex' };
    const plain = {
      main: dog,
      list: [[dog]],
      set: [dog],
      map: { a: dog },
      record: { a: dog },
      chosen: dog,
      mapped: dog,
    };

    const zoo = await run(Zoo, plain, { targetMaps: [{ target: Zoo, properties: { mapped: Animal } }] });

    const rex = make(Dog, { name: 'Rex' });
    expect(zoo).toStrictEqual(
      make(Zoo, {
        main: rex,
        list: [[rex]],
        set: new Set([rex]),
        map: new Map([['a', rex]]),
        record: { a: rex },
        chosen: rex,
        mapped: rex,
      }),
    );
  });

  it('takes the discriminator of the @Type of the property, when it has one, in its place', async () => {
    class Zoo {
      @Type(() => Animal, {
        discriminator: {
          property: 'species',
          subTypes: [
            { name: 'canis', value: Dog },
            { name: 'lupus', value: Wolf },
          ],
        },
      })
      animal: Animal;

      // The class that the type function names does not count.
      @Type(() => Cat, { discriminator: { property: 'species', subTypes: [{ name: 'canis', value: Dog }] } })
      other: Animal;
    }

    expect(await run(Zoo, { animal: { species: 'canis', type: 'cat' }, other: { species: 'canis' } })).toStrictEqual(
      make(Zoo, { animal: make(Dog, { type: 'cat' }), other: new Dog() }),
    );
    expect(await run(Zoo, { animal: { species: 'lupus' } })).toStrictEqual(make(Zoo, { animal: new Wolf() }));
    await expect(run(Zoo, { animal: { type: 'dog' } })).rejects.toMatchObject({ path: ['animal', 'species'] });
  });

  it('accepts for a subclass its own name only, or those of the classes that extend it', async () => {
    @Discriminator({
      property: 'type',
      subTypes: () => [
        { name: 'node', value: Node },
        { name: 'leaf', value: Leaf },
        { name: 'other', value: Other },
      ],
      fallback: () => Other,
    })
    class Base {}
    class Node extends Base {}
    class Leaf extends Node {}
    class Other extends Base {}
    class Holder {
      @Type(() => Dog)
      dog: Dog;
    }

    await expect(run(Dog, { type: 'cat' })).rejects.toMatchObject({ path: ['type'], names: ['dog'] });
    await expect(run(Holder, { dog: { type: 'cat' } })).rejects.toMatchObject({
      path: ['dog', 'type'],
      names: ['dog'],
    });
    expect(await run(Dog, { type: 'dog', barks: true })).toStrictEqual(make(Dog, { barks: true }));
    expect(await run(Node, [{ type: 'node' }, { type: 'leaf' }])).toStrictEqual([new Node(), new Leaf()]);
    // The fallback is for the classes that it extends too: the result is always an instance of the class asked for.
    expect(await run(Base, { type: 'x' })).toStrictEqual(new Other());
    expect(await run(Other, { type: 'x' })).toStrictEqual(new Other());
    // Without a name, it may be any of them.
    for (const plain of [{ type: 'x' }, {}]) {
      await expect(run(Node, plain)).rejects.toMatchObject({ names: ['node', 'leaf'] });
    }
    await expect(run(Node, { type: 'other' })).rejects.toThrow(DiscriminatorError);
  });

  it('needs no name when the class asked for is the only one accepted', async () => {
    @Discriminator({
      property: 'type',
      subTypes: () => [{ name: 'only', value: Only }],
      fallback: () => Other,
    })
    class Base {}
    class Only extends Base {}
    class Other extends Only {}
    class Holder {
      // The type function does not say which class is asked for: the discriminator does.
      @Type(() => Dog, { discriminator: { property: 'kind', subTypes: [{ name: 'dog', value: Dog }] } })
      dog: Dog;
    }

    expect(await run(Dog, { name: 'Rex' })).toStrictEqual(make(Dog, { name: 'Rex' }));
    expect(await run(Dog, { name: 'Rex', type: undefined })).toStrictEqual(make(Dog, { name: 'Rex' }));
    expect(await run(Only, {})).toStrictEqual(new Only());
    expect(await run(Only, { type: 'x' })).toStrictEqual(new Other());
    expect(await run(Base, {})).toStrictEqual(new Other());
    await expect(run(Dog, { type: null })).rejects.toThrow(DiscriminatorError);
    await expect(run(Animal, {})).rejects.toThrow(DiscriminatorError);
    await expect(run(Holder, { dog: {} })).rejects.toThrow(DiscriminatorError);
  });

  it('gives an instance the nearest class listed, whatever name it holds', async () => {
    class Zoo {
      @Type(() => Animal)
      animals: Animal[];
    }
    const animals = [make(Dog, { type: 'cat', name: 'Rex' }), make(Puppy, { weeks: 3 }), make(Cat)];

    expect((await run(Zoo, { animals })).animals).toStrictEqual([
      make(Dog, { name: 'Rex' }),
      make(Dog, { weeks: 3 }),
      new Cat(),
    ]);
    // One of a class that is not listed is data, which has to give a name.
    expect((await run(Zoo, { animals: [make(Wolf, { type: 'dog' })] })).animals).toStrictEqual([new Dog()]);
    await expect(run(Zoo, { animals: [new Wolf()] })).rejects.toMatchObject({ path: ['animals', 0, 'type'] });
  });

  it('keeps the class of an instance where no class is asked for, listed or not', async () => {
    class Holder {
      animals: Animal[];
    }
    const animals = [make(Dog, { type: 'cat', name: 'Rex' }), make(Puppy, { weeks: 3 }), new Wolf()];

    const holder = await run(Holder, { animals });

    expect(holder.animals).toStrictEqual([make(Dog, { name: 'Rex' }), make(Puppy, { weeks: 3 }), new Wolf()]);
    expect(holder.animals[0]).not.toBe(animals[0]);
  });

  it('refuses a class of the hierarchy that is not listed, whatever the value', async () => {
    const message =
      'The discriminator "type" of @Discriminator() on Animal has no subtype for the class Wolf: add Wolf to its subTypes.';
    class Holder {
      @Type(() => Wolf)
      wolf: Wolf;
    }

    for (const plain of [{}, { type: 'dog' }, new Wolf()]) {
      await expect(run(Wolf, plain)).rejects.toThrow(new TypeError(message));
      await expect(run(Holder, { wolf: plain })).rejects.toThrow(new TypeError(message));
      await expect(run(Wolf, plain)).rejects.not.toBeInstanceOf(DiscriminatorError);
    }
    expect(await run(Holder, { wolf: null })).toStrictEqual(make(Holder, { wolf: null }));
    await expect(run(Puppy, { type: 'dog' })).rejects.toThrow('has no subtype for the class Puppy:');
  });

  it('leaves the property out of the instances, unless keepDiscriminatorProperty', async () => {
    @Discriminator({
      property: 'kind',
      subTypes: () => [{ name: 'circle', value: Circle }],
      keepDiscriminatorProperty: true,
    })
    class Shape {
      kind: string;
    }
    class Circle extends Shape {}
    class Holder {
      @Type(() => Shape)
      kept: Shape;

      @Type(() => Shape, { keepDiscriminatorProperty: false })
      left: Shape;

      @Type(() => Animal, { keepDiscriminatorProperty: true })
      animal: Animal;

      @Type(() => Animal, { keepDiscriminatorProperty: undefined })
      other: Animal;
    }
    const circle = { kind: 'circle' };
    const dog = { type: 'dog' };

    expect(await run(Shape, circle)).toStrictEqual(make(Circle, { kind: 'circle' }));
    expect(await run(Holder, { kept: circle, left: circle, animal: dog, other: dog })).toStrictEqual(
      make(Holder, {
        kept: make(Circle, { kind: 'circle' }),
        left: new Circle(),
        animal: make(Dog, { type: 'dog' }),
        other: new Dog(),
      }),
    );
  });

  it('reads the key that property writes, whatever the names of the properties are', async () => {
    @Discriminator({
      property: 'shapeKind',
      subTypes: () => [{ name: 'circle', value: Circle }],
      keepDiscriminatorProperty: true,
    })
    class Shape {
      @Expose({ name: 'the_kind' })
      shapeKind: string;

      cornerCount: number;
    }
    class Circle extends Shape {}

    const plain = { shapeKind: 'circle', the_kind: 'mine', corner_count: 0 };

    // Once kept, it follows the decorators as any other property: its name in the plain objects is another one.
    expect(await run(Shape, plain, { namingPolicy: snakeCaseNaming })).toStrictEqual(
      make(Circle, { shapeKind: 'mine', cornerCount: 0 }),
    );
    await expect(run(Shape, { the_kind: 'circle' })).rejects.toMatchObject({ path: ['shapeKind'] });
  });

  it('gives createInstance the class found', async () => {
    const createInstance = jest.fn((cls: ClassConstructor<object>) => new cls());
    const plain = { type: 'dog' };

    await run(Animal, plain, { createInstance });

    expect(createInstance.mock.calls).toEqual([[Dog, plain]]);
  });

  it('applies the decorators of the subclass, whose own hierarchy may go deeper', async () => {
    class Zoo {
      @Type(() => Animal)
      animal: Animal;
    }
    @Discriminator({ property: 'type', subTypes: () => [{ name: 'house', value: House }] })
    class Building {}
    class House extends Building {
      @Type(() => Building)
      annex: Building;

      @Expose({ name: 'pet' })
      @Type(() => Animal)
      dog: Animal;
    }

    const house = await run(Building, { type: 'house', annex: { type: 'house', pet: { type: 'dog' } }, pet: null });

    expect(house).toStrictEqual(make(House, { annex: make(House, { dog: new Dog() }), dog: null }));
    expect(await run(Zoo, { animal: { type: 'dog', animal: 1 } })).toStrictEqual(
      make(Zoo, { animal: make(Dog, { animal: 1 }) }),
    );
  });
});

// A discriminator is read when a value first needs it, once the modules that import each other have loaded.
describe('the list of a discriminator', () => {
  class Circle {}
  class Square {}

  /** The two ways to declare one, on a class and on a property, with how the errors tell where. */
  const declarations: [string, (discriminator: DiscriminatorDescriptor) => () => unknown, string][] = [
    [
      '@Discriminator()',
      discriminator => {
        @Discriminator(discriminator)
        class Shape {}
        return () => plainToInstance(Shape, { kind: 'circle' });
      },
      '@Discriminator() on Shape',
    ],
    [
      '@Type()',
      discriminator => {
        class Drawing {
          @Type(() => Circle, { discriminator })
          shape: unknown;
        }
        return () => plainToInstance(Drawing, { shape: { kind: 'circle' } }).shape;
      },
      'Drawing.shape',
    ],
  ];

  describe.each(declarations)('of %s', (_name, declare, place) => {
    it('comes from its function at the first use, once', () => {
      const subTypes = jest.fn(() => [{ name: 'square', value: Square }]);
      const use = declare({ property: 'kind', subTypes, fallback: () => Circle });
      expect(subTypes).not.toHaveBeenCalled();

      for (let count = 0; count < 3; count++) attempt(use);

      expect(subTypes).toHaveBeenCalledTimes(1);
      expect(subTypes).toHaveBeenCalledWith();
    });

    it('is asked for again after its function has failed', () => {
      let isLoaded = false;
      const subTypes = jest.fn(() => {
        if (!isLoaded) throw new Error('Not loaded.');
        return [{ name: 'circle', value: Circle }];
      });
      const use = declare({ property: 'kind', subTypes });

      expect(use).toThrow('Not loaded.');
      expect(use).toThrow('Not loaded.');
      isLoaded = true;
      attempt(use);
      attempt(use);
      expect(subTypes).toHaveBeenCalledTimes(3);
    });

    const missing = 'its subTypes function gives none for it, so check the import of the class.';

    it.each<[string, unknown, string, string?]>([
      [
        'an item whose class is not defined yet',
        [{ name: 'circle', value: undefined }],
        'a subtype without a class, "circle": with circular imports, give subTypes as a function.',
        `a subtype without a class, "circle": ${missing}`,
      ],
      [
        'an item without a class and without a name',
        [{ name: 'square', value: Square }, null],
        'a subtype without a class, item 1: with circular imports, give subTypes as a function.',
        `a subtype without a class, item 1: ${missing}`,
      ],
      [
        'an item without a name',
        [{ value: Circle }],
        'a subtype without a name, Circle: give it a string or a number.',
      ],
      [
        'an item whose name is no string and no number',
        [{ name: null, value: Circle }],
        'a subtype without a name, Circle: give it a string or a number.',
      ],
    ])('is refused when it is read, with %s', (_case, list, found, foundByFunction = found) => {
      const given = list as DiscriminatorSubType[];
      for (const [subTypes, what] of [
        [given, found],
        [() => given, foundByFunction],
      ] as const) {
        const use = declare({ property: 'kind', subTypes });
        const error = new TypeError(`The discriminator "kind" of ${place} has ${what}`);

        expect(use).toThrow(error);
        expect(use).toThrow(error);
      }
    });

    it('is refused when it is read, when it is no list', () => {
      const given = { circle: Circle } as unknown as DiscriminatorSubType[];
      const message = `The discriminator "kind" of ${place} takes a list of subtypes, or a function that returns one.`;

      for (const subTypes of [given, () => given]) {
        expect(declare({ property: 'kind', subTypes })).toThrow(new TypeError(message));
      }
    });

    it('is refused when its fallback gives no class', () => {
      const use = declare({ property: 'kind', subTypes: [], fallback: () => undefined as never });

      const message = `The discriminator "kind" of ${place} has a fallback that gives no class: check the import of the class.`;
      expect(use).toThrow(new TypeError(message));
    });

    it('is refused when it is applied, when its fallback is the class itself', () => {
      const fallback = Circle as unknown as () => typeof Circle;

      expect(() => declare({ property: 'kind', subTypes: [], fallback })).toThrow(
        /takes a function that returns the class, not the class itself: \{ fallback: \(\) => Circle \}\.$/,
      );
    });

    it.each(['', '__proto__', 1, undefined, null])('takes no property named %p, when it is applied', property => {
      expect(() => declare({ property: property as string, subTypes: [] })).toThrow(TypeError);
    });
  });

  it('stays as it was when it was first read', () => {
    class Shape {}
    class Round extends Shape {}
    class Flat extends Shape {}
    const subTypes: DiscriminatorSubType[] = [{ name: 'round', value: Round }];
    Discriminator({ property: 'kind', subTypes })(Shape);
    expect(plainToInstance(Shape, { kind: 'round' })).toBeInstanceOf(Round);

    subTypes.push({ name: 'flat', value: Flat });
    (subTypes[0] as DiscriminatorSubType).value = Flat;

    expect(() => plainToInstance(Shape, { kind: 'flat' })).toThrow(DiscriminatorError);
    expect(plainToInstance(Shape, { kind: 'round' })).toBeInstanceOf(Round);
    expect(defaultMetadataStorage.findDiscriminator(Shape)?.subTypes).toEqual([{ name: 'round', value: Round }]);
  });

  it('gives a name that two classes have to the first', () => {
    class Drawing {
      @Type(() => Circle, {
        discriminator: {
          property: 'kind',
          subTypes: [
            { name: 'round', value: Circle },
            { name: 'round', value: Square },
          ],
        },
      })
      shape: unknown;
    }

    expect(plainToInstance(Drawing, { shape: { kind: 'round' } }).shape).toBeInstanceOf(Circle);
    // It is still a name of the other class.
    expect(instanceToPlain(make(Drawing, { shape: new Square() }))).toEqual({ shape: { kind: 'round' } });
  });

  it('says what is wrong with an empty one', () => {
    class Drawing {
      @Type(() => Circle, { discriminator: { property: 'kind', subTypes: [] } })
      shape: unknown;
    }

    expect(() => plainToInstance(Drawing, { shape: {} })).toThrow(
      new TypeError(
        'The discriminator "kind" of Drawing.shape has no subtypes: add the classes of its values to its subTypes.',
      ),
    );
  });

  /** Runs a transformation that may fail: what matters is what it asked for. */
  function attempt(run: () => unknown): void {
    try {
      run();
    } catch {
      // The classes of these tests do not extend the one with the decorator.
    }
  }
});

describe('the declaration of @Discriminator()', () => {
  const options: DiscriminatorOptions = { property: 'type', subTypes: () => [{ name: 'child', value: Object }] };

  it('takes one for each hierarchy of classes, when a class of it is first used', () => {
    @Discriminator(options)
    class Parent {}
    @Discriminator(options)
    class Child extends Parent {}
    class Grandchild extends Child {}
    @Discriminator(options)
    @Discriminator(options)
    class Twice {}
    const suffix = ': a class hierarchy takes one, on the class that the others extend.';

    expect(() => plainToInstance(Parent, { type: 'child' })).toThrow(TypeError);
    for (const cls of [Child, Grandchild]) {
      const error = new TypeError(`Child and Parent both have @Discriminator()${suffix}`);
      expect(() => plainToInstance(cls, {})).toThrow(error);
      expect(() => instanceToPlain(new cls())).toThrow(error);
      expect(() => instanceToInstance(new cls())).toThrow(error);
      expect(() => defaultMetadataStorage.findDiscriminator(cls)).toThrow(error);
    }
    expect(() => plainToInstance(Twice, {})).toThrow(new TypeError(`Twice has @Discriminator() twice${suffix}`));
  });

  it('is for classes: @Type() takes that of a property', () => {
    const decorator = Discriminator(options) as unknown as (target: object, key: unknown) => void;
    const message = '@Discriminator() is for classes: give the discriminator of a property to @Type().';

    for (const key of ['shape', Symbol('shape'), { kind: 'field', name: 'shape' }, { kind: 'method', name: 'draw' }]) {
      expect(() => {
        decorator(class Drawing {}.prototype, key);
      }).toThrow(new TypeError(message));
    }
  });

  it.each(['', '__proto__'])('names the class whose property is %p', property => {
    class Shape {}

    expect(() => {
      Discriminator({ ...options, property })(Shape);
    }).toThrow('@Discriminator() on Shape');
  });

  it.each(['', '__proto__'])('names the property whose @Type() has a discriminator with the property %p', property => {
    class Drawing {
      shape: unknown;
    }
    const context = { kind: 'field', name: 'shape', metadata: {} } as unknown as ClassFieldDecoratorContext;
    const decorator = Type(() => Object, { discriminator: { ...options, property } });

    expect(() => {
      decorator(undefined, context);
    }).toThrow('The discriminator of @Type() on shape needs the property that names the class');
    expect(() => {
      decorator(Drawing.prototype, 'shape');
    }).toThrow('The discriminator of @Type() on shape needs the property that names the class');
  });

  it('writes no name for an instance of the fallback, which has none', () => {
    class Unknown {}
    class Shape {}
    Discriminator({ property: 'kind', subTypes: [], fallback: () => Unknown })(Shape);
    class Drawing {
      @Type(() => Object, { discriminator: { property: 'kind', subTypes: [], fallback: () => Unknown } })
      shape = new Unknown();
    }

    expect(instanceToPlain(new Drawing())).toStrictEqual({ shape: {} });
  });
});
