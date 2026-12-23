import {
  type ClassTransformOptions,
  Discriminator,
  type DiscriminatorDescriptor,
  Exclude,
  Expose,
  instanceToInstance,
  instanceToInstanceAsync,
  instanceToPlain,
  instanceToPlainAsync,
  plainToInstance,
  Transform,
  Type,
} from '../../src/index';

/** Makes an instance with the properties given, which its class declares without values. */
function make<T extends object>(cls: new () => T, properties: object = {}): T {
  return Object.assign(new cls(), properties);
}

type Transformation = (value: object, options?: ClassTransformOptions) => Promise<unknown>;

// The error of a sync transformation rejects the promise too, for one set of tests to check both.
const toPlain: [string, Transformation][] = [
  ['instanceToPlain', (value, options) => Promise.resolve().then(() => instanceToPlain(value, options))],
  ['instanceToPlainAsync', instanceToPlainAsync],
];
const toCopy: [string, Transformation][] = [
  ['instanceToInstance', (value, options) => Promise.resolve().then(() => instanceToInstance(value, options))],
  ['instanceToInstanceAsync', instanceToInstanceAsync],
];

const subTypes: () => { name: string | number; value: new () => Shape }[] = () => [
  { name: 'circle', value: Circle },
  { name: 'ellipse', value: Circle },
  { name: 4, value: Square },
];

@Discriminator({ property: 'kind', subTypes })
class Shape {
  kind?: unknown;
}

class Circle extends Shape {
  radius: number;
}

class Square extends Shape {
  side: number;
}

// instanceToPlain writes the name that plainToInstance reads, whichever way the discriminator is declared.
describe.each(toPlain)('%s and the name of the class of an instance', (_name, run) => {
  class Other {
    side: number;
  }
  const discriminator: DiscriminatorDescriptor = { property: 'kind', subTypes };

  class ByClass {
    @Type(() => Shape)
    shapes: unknown[];
  }
  class ByProperty {
    @Type(() => Object, { discriminator })
    shapes: unknown[];
  }

  describe.each([
    ['@Discriminator() on the class', ByClass, '@Discriminator() on Shape'],
    ['the discriminator of @Type()', ByProperty, 'ByProperty.shapes'],
  ])('with %s', (_way, Drawing, place) => {
    const write = async (...shapes: unknown[]): Promise<unknown> =>
      ((await run(make(Drawing, { shapes }))) as { shapes: unknown }).shapes;

    it('is the first one listed for the class, after its properties', async () => {
      const shapes = (await write(make(Square, { side: 2 }), make(Circle, { radius: 1 }))) as object[];

      expect(shapes).toEqual([
        { kind: 4, side: 2 },
        { kind: 'circle', radius: 1 },
      ]);
    });

    it('is the one that the instance holds, when it is a name of its class', async () => {
      expect(await write(make(Circle, { kind: 'ellipse' }), make(Circle, { kind: 'circle' }))).toEqual([
        { kind: 'ellipse' },
        { kind: 'circle' },
      ]);
    });

    it.each([4, 'square', '4', null, undefined, {}])(
      'replaces a value that is no name of its class: %p',
      async kind => {
        expect(await write(make(Circle, { kind }))).toEqual([{ kind: 'circle' }]);
      },
    );

    it('leads back to the class', async () => {
      const kept = plainToInstance(Drawing, { shapes: [{ kind: 'ellipse' }, { kind: 4 }] });

      expect(await write(...kept.shapes)).toEqual([{ kind: 'circle' }, { kind: 4 }]);
      expect(plainToInstance(Drawing, { shapes: await write(new Circle(), new Square()) })).toStrictEqual(
        make(Drawing, { shapes: [new Circle(), new Square()] }),
      );
    });

    it('is that of the nearest class listed, for an instance of a subclass, which shows no more', async () => {
      class Ring extends Circle {
        @Exclude()
        secret = 's';

        @Expose({ name: 'inner_radius' })
        innerRadius = 1;
      }
      class Dot extends Ring {}

      expect(await write(make(Ring, { radius: 2 }), make(Dot, { radius: 3, kind: 'ellipse' }))).toEqual([
        { kind: 'circle', radius: 2, inner_radius: 1 },
        { kind: 'ellipse', radius: 3, inner_radius: 1 },
      ]);
    });

    it('is refused for a class that is not listed', async () => {
      class Triangle extends Shape {}

      for (const [shape, name] of [
        [new Triangle(), 'Triangle'],
        [new Shape(), 'Shape'],
      ] as const) {
        const error = new TypeError(
          `The discriminator "kind" of ${place} has no subtype for the class ${name}: add ${name} to its subTypes.`,
        );
        await expect(write(shape)).rejects.toThrow(error);
      }
    });

    it('chooses the decorators of a plain object that holds one, which keeps it', async () => {
      const shapes = [{ kind: 'ellipse', radius: 1 }, { kind: 'hexagon', side: 1 }, { side: 2 }];

      expect(await write(...shapes)).toEqual(shapes);
    });

    it('is written for the values of a @Transform function', async () => {
      class Computed extends Drawing {
        @Transform(() => [make(Square, { side: 1 }), { kind: 'circle' }, { side: 1 }])
        override shapes: unknown[] = [];
      }

      expect(await run(new Computed())).toEqual({
        shapes: [{ kind: 4, side: 1 }, { kind: 'circle' }, { side: 1 }],
      });
    });

    it('waits for what the instance holds, when that is a promise', async () => {
      const shapes = [
        make(Circle, { kind: Promise.resolve('ellipse') }),
        make(Circle, { radius: Promise.resolve(1), kind: Promise.resolve('x') }),
      ];

      const plain = await instanceToPlainAsync(make(Drawing, { shapes }));

      expect(plain).toEqual({ shapes: [{ kind: 'ellipse' }, { kind: 'circle', radius: 1 }] });
    });
  });

  it('refuses an instance of another class at a property with a discriminator of its own', async () => {
    const drawing = make(ByProperty, { shapes: [new Other()] });

    await expect(run(drawing)).rejects.toThrow(
      'The discriminator "kind" of ByProperty.shapes has no subtype for the class Other: add Other to its subTypes.',
    );
  });

  it('writes an instance from outside the hierarchy with the decorators of the class named, or of its name', async () => {
    @Discriminator({ property: 'kind', subTypes: () => [{ name: 'admin', value: AdminDto }] })
    @Exclude()
    class UserDto {
      @Expose()
      id: number;
    }
    class AdminDto extends UserDto {
      @Expose()
      level: number;
    }
    class User {
      id = 1;
      level = 2;
      password = 'secret';
      kind?: string;
    }
    class Post {
      @Type(() => UserDto)
      users: User[];
    }

    expect(await run(make(Post, { users: [new User(), make(User, { kind: 'admin' })] }))).toEqual({
      users: [{ id: 1 }, { id: 1, level: 2, kind: 'admin' }],
    });
  });

  it('writes it wherever the instance is, without a @Type too', async () => {
    class Holder {
      one = new Circle();
      list = [new Circle()];
      set = new Set([new Circle()]);
      map = new Map([['a', new Circle()]]);
      plain = { nested: new Square() };
      unlisted = make(class Ring extends Circle {}, { radius: 1 });
    }
    const circle = { kind: 'circle' };

    expect(await run(new Holder())).toEqual({
      one: circle,
      list: [circle],
      set: [circle],
      map: { a: circle },
      plain: { nested: { kind: 4 } },
      unlisted: { kind: 'circle', radius: 1 },
    });
    expect(await run(new Square())).toEqual({ kind: 4 });
    expect(await run([new Square()])).toEqual([{ kind: 4 }]);
  });

  it('writes it whatever the decorators and the options leave out', async () => {
    @Discriminator({
      property: '_kind',
      subTypes: () => [
        { name: 'round', value: Round },
        { name: 'o', value: Round },
      ],
    })
    class Base {}
    class Round extends Base {
      @Exclude()
      _kind?: string;

      @Expose()
      radius = 1;
    }
    const round = { _kind: 'round', radius: 1 };

    expect(await run(new Round())).toEqual(round);
    expect(await run(make(Round, { _kind: 'o' }))).toEqual({ _kind: 'o', radius: 1 });
    expect(await run(new Round(), { excludePrefixes: ['_'] })).toEqual(round);
    expect(await run(new Round(), { strategy: 'excludeAll' })).toEqual(round);
    expect(await run(new Round(), { excludeExtraneousValues: true })).toEqual(round);
    expect(await run(make(Round, { _kind: 'x' }), { ignoreDecorators: true })).toEqual(round);
  });

  it('keeps the name that another property writes there, when it is one of the class', async () => {
    @Discriminator({
      property: 'kind',
      subTypes: () => [
        { name: 'a', value: Letter },
        { name: 'b', value: Letter },
        { name: 'c', value: Letter },
      ],
    })
    class Base {}
    class Letter extends Base {
      @Exclude()
      kind = 'b';

      @Expose({ name: 'kind' })
      letterName = 'c';
    }

    expect(await run(new Letter())).toEqual({ kind: 'c' });
    expect(await run(make(Letter, { letterName: 'x' }))).toEqual({ kind: 'b' });
    expect(await run(make(Letter, { letterName: 'x', kind: 'y' }))).toEqual({ kind: 'a' });
  });

  it('writes the name that an instance of the fallback class holds, if any', async () => {
    class Unknown {
      kind?: unknown;
      size = 1;
    }
    class Holder {
      @Type(() => Shape, { discriminator: { ...discriminator, fallback: () => Unknown } })
      shapes: unknown[];
    }
    @Discriminator({ property: 'kind', subTypes: () => [{ name: 'a', value: A }], fallback: () => Fallback })
    class Base {}
    class A extends Base {}
    class Fallback extends Base {
      @Exclude()
      kind?: string;
    }

    const shapes = [make(Unknown, { kind: 'hexagon' }), new Unknown(), new Circle()];
    expect(await run(make(Holder, { shapes }))).toEqual({
      shapes: [{ kind: 'hexagon', size: 1 }, { size: 1 }, { kind: 'circle' }],
    });
    expect(await run([make(Fallback, { kind: 'x' }), new Fallback(), new A()])).toEqual([
      { kind: 'x' },
      {},
      { kind: 'a' },
    ]);
    // An object is no name.
    expect(await run([make(Fallback, { kind: 7 }), make(Fallback, { kind: { a: 1 } })])).toEqual([{ kind: 7 }, {}]);
    // The plain object of the class itself comes back as the fallback.
    expect(await run(new Base())).toEqual({});
    await expect(run(new (class Third extends Base {})())).rejects.toThrow('has no subtype for the class Third:');
  });

  it('gives an instance of a subtype all that its own decorators show, unlike a @Type without a discriminator', async () => {
    @Discriminator({ property: 'kind', subTypes: () => [{ name: 'user', value: User }] })
    @Exclude()
    class PublicUser {
      @Expose()
      id = 1;
    }
    class User extends PublicUser {
      @Expose()
      email = 'ada@example.com';
    }
    class Admin extends User {
      @Expose()
      token = 'secret';
    }
    class Post {
      @Type(() => PublicUser)
      authors = [new User(), new Admin()];

      untyped = new Admin();
    }

    const written = { kind: 'user', id: 1, email: 'ada@example.com' };
    expect(await run(new Post())).toEqual({ authors: [written, written], untyped: { ...written, token: 'secret' } });
  });

  it('shows of an instance no more than a class above its hierarchy does, where the place names one', async () => {
    @Exclude()
    class Entity {
      @Expose()
      id = 1;
    }
    @Discriminator({ property: 'kind', subTypes: () => [{ name: 'user', value: User }] })
    class Account extends Entity {}
    class User extends Account {
      @Expose()
      email = 'ada@example.com';
    }
    class Post {
      @Type(() => Entity)
      author = new User();
    }

    expect(await run(new Post())).toEqual({ author: { kind: 'user', id: 1 } });
  });

  it('shows of an instance no more than a class below its nearest listed one does, where the place names one', async () => {
    @Discriminator({ property: 'kind', subTypes: () => [{ name: 'user', value: User }] })
    class Account {
      id = 1;
    }
    class User extends Account {
      email = 'ada@example.com';
    }
    class Guest extends User {
      @Expose({ groups: ['admin'] })
      override email = '';
    }
    class NamedGuest extends Guest {
      @Expose()
      override email = 'guest@example.com';
    }
    class Post {
      @Type(() => Guest)
      author = new NamedGuest();
    }

    expect(await run(new Post())).toEqual({ author: { kind: 'user', id: 1 } });
    expect(await run(new NamedGuest())).toEqual({ kind: 'user', id: 1, email: 'guest@example.com' });
  });

  it('writes the name that the @Type of the property gives its class, when it has a discriminator', async () => {
    class Drawing {
      @Type(() => Object, { discriminator: { property: 'form', subTypes: [{ name: 'round', value: Circle }] } })
      shape: Shape = make(Circle, { radius: 1 });
    }

    expect(await run(new Drawing())).toEqual({ shape: { form: 'round', radius: 1 } });
  });

  it('writes a discriminated list under @Exclude() on the class (typestack/class-transformer#1198)', async () => {
    @Exclude()
    class Drawing {
      @Expose()
      @Type(() => Object, { discriminator })
      shapes: Shape[] = [make(Circle, { radius: 1 }), make(Square, { side: 2 })];

      hidden = 1;
    }

    const plain = {
      shapes: [
        { kind: 'circle', radius: 1 },
        { kind: 4, side: 2 },
      ],
    };
    expect(await run(new Drawing())).toEqual(plain);
    expect(plainToInstance(Drawing, plain).shapes).toStrictEqual(new Drawing().shapes);
  });
});

it('the name of the class comes after the properties of the instance, also when they settle later', async () => {
  @Discriminator({ property: 'kind', subTypes: () => [{ name: 'dot', value: Dot }] })
  class Base {}
  class Dot extends Base {}
  const dot = make(Dot, { a: Promise.resolve(1), b: 2 });

  expect(Object.keys(instanceToPlain(dot))).toEqual(['a', 'b', 'kind']);
  expect(Object.keys(await instanceToPlainAsync(dot))).toEqual(['a', 'b', 'kind']);
  // One that the instance has keeps its place.
  expect(Object.keys(instanceToPlain(make(Dot, { kind: 'x', b: 2 })))).toEqual(['kind', 'b']);
});

describe.each(toCopy)('%s and the instances of a hierarchy with a discriminator', (_name, run) => {
  class Triangle extends Shape {
    corners = 3;
  }
  class ByClass {
    @Type(() => Shape)
    shapes: unknown[];
  }
  class ByProperty {
    @Type(() => Object, { discriminator: { property: 'kind', subTypes } })
    shapes: unknown[];
  }

  it.each([
    ['@Discriminator() on the class', ByClass],
    ['the discriminator of @Type()', ByProperty],
  ])('keeps the class of each, listed or not, and writes no name: %s', async (_way, Drawing) => {
    const shapes = [make(Circle, { radius: 1 }), make(Square, { kind: 'x' }), new Triangle(), new Shape()];
    const drawing = make(Drawing, { shapes });

    const copy = (await run(drawing)) as typeof drawing;

    expect(copy).toStrictEqual(drawing);
    copy.shapes.forEach((shape, index) => {
      expect(shape).not.toBe(shapes[index]);
      expect(Object.hasOwn(shape as object, 'kind')).toBe(true);
    });
  });

  it('makes of a plain object an instance of the class that it names', async () => {
    class Disc {
      @Type(() => Circle)
      shape: unknown;
    }
    const plain = [{ kind: 'circle', radius: 1 }, { kind: 'x' }];

    expect(await run(make(ByClass, { shapes: plain }))).toStrictEqual(
      make(ByClass, { shapes: [make(Circle, { kind: 'circle', radius: 1 }), make(Shape, { kind: 'x' })] }),
    );
    expect(await run(make(ByProperty, { shapes: plain }))).toStrictEqual(
      make(ByProperty, { shapes: [make(Circle, { kind: 'circle', radius: 1 }), { kind: 'x' }] }),
    );
    // Where the place asks for a subclass, the name of another one names nothing.
    expect(await run(make(Disc, { shape: { kind: 4 } }))).toStrictEqual(
      make(Disc, { shape: make(Circle, { kind: 4 }) }),
    );
  });

  it('shows of an instance of a subclass that is not listed no more than its nearest listed class does', async () => {
    @Discriminator({ property: 'kind', subTypes: () => [{ name: 'user', value: User }] })
    @Exclude()
    class Account {}
    class User extends Account {
      @Expose()
      email: string;
    }
    class Admin extends User {
      @Expose()
      token: string;
    }
    class Post {
      @Type(() => Account)
      authors: unknown[];
    }
    const admin = make(Admin, { email: 'ada@example.com', token: 'secret' });

    expect(await run(make(Post, { authors: [admin] }))).toStrictEqual(
      make(Post, { authors: [make(Admin, { email: 'ada@example.com' })] }),
    );
    expect(await run(admin)).toStrictEqual(admin);
  });

  it('does so where the @Type of the property has the discriminator', async () => {
    @Exclude()
    class User {
      @Expose()
      email: string;
    }
    class Admin extends User {
      @Expose()
      token: string;
    }
    class Post {
      @Type(() => Object, { discriminator: { property: 'kind', subTypes: [{ name: 'user', value: User }] } })
      author: unknown;
    }
    const admin = make(Admin, { email: 'ada@example.com', token: 'secret' });

    expect(await run(make(Post, { author: admin }))).toStrictEqual(
      make(Post, { author: make(Admin, { email: 'ada@example.com' }) }),
    );
  });
});
