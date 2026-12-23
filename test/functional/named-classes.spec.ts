import {
  type AnyClass,
  type ClassTransformOptions,
  Exclude,
  Expose,
  instanceToInstance,
  instanceToInstanceAsync,
  instanceToPlain,
  instanceToPlainAsync,
  plainToInstance,
  plainToInstanceAsync,
  Transform,
  Type,
} from '../../src/index';

type Transformation = (value: object, options?: ClassTransformOptions) => unknown;

const toPlain: [string, Transformation][] = [
  ['instanceToPlain', instanceToPlain],
  ['instanceToPlainAsync', instanceToPlainAsync],
];
const toCopy: [string, Transformation][] = [
  ['instanceToInstance', instanceToInstance],
  ['instanceToInstanceAsync', instanceToInstanceAsync],
];

/** Makes an instance with the properties given, which its class declares without values. */
function make<T extends object>(cls: new () => T, properties: object): T {
  return Object.assign(new cls(), properties);
}

// An instance of a subclass is written with its own decorators, and never shows a property that the class named by
// @Type leaves out.
describe('an instance of a subclass of the class that its place names', () => {
  class Photo {
    @Expose()
    id: number;
  }
  class Place {
    name: string;

    @Exclude()
    position: string;
  }
  class SecretPhoto extends Photo {
    @Exclude()
    secret: string;

    @Expose({ name: 'taken_at' })
    @Transform(({ value }) => `at ${String(value)}`)
    takenAt: string;

    @Type(() => Place)
    place: Place;
  }
  const photo = (id: number): SecretPhoto =>
    make(SecretPhoto, {
      id,
      secret: 's',
      takenAt: 'noon',
      place: make(Place, { name: 'Rome', position: '41.9, 12.5' }),
    });
  const written = (id: number) => ({ id, taken_at: 'at noon', place: { name: 'Rome' } });

  it.each(toPlain)('%s writes it with the decorators of its own class, at every place', async (_name, run) => {
    class Album {
      @Type(() => Photo)
      cover: Photo = photo(1);

      @Type(() => Photo)
      list: Photo[] = [photo(2)];

      @Type(() => Photo)
      nested: Photo[][] = [[photo(3)]];

      @Type(() => Photo)
      set = new Set([photo(4)]);

      @Type(() => Photo)
      map = new Map([['a', photo(5)]]);

      @Type(() => Photo, { collection: Object })
      record: Record<string, Photo> = { a: photo(6) };

      untyped = photo(7);
      mapped = photo(8);
    }
    const targetMaps = [{ target: Album, properties: { mapped: Photo } }];

    expect(await run(new Album(), { targetMaps })).toEqual({
      cover: written(1),
      list: [written(2)],
      nested: [[written(3)]],
      set: [written(4)],
      map: { a: written(5) },
      record: { a: written(6) },
      untyped: written(7),
      mapped: written(8),
    });
  });

  it.each(toCopy)('%s gives an instance of its own class, with its decorators', async (_name, run) => {
    class Album {
      @Type(() => Photo)
      cover: Photo;

      @Type(() => Photo)
      list: Photo[];
    }
    const album = make(Album, { cover: photo(1), list: [photo(2)] });

    const copy = (await run(album)) as Album;

    const place = make(Place, { name: 'Rome' });
    expect(copy.cover).toStrictEqual(make(SecretPhoto, { id: 1, takenAt: 'at noon', place }));
    expect(copy.list).toStrictEqual([make(SecretPhoto, { id: 2, takenAt: 'at noon', place })]);
    expect(copy.cover).not.toBe(album.cover);
  });

  // Each: how the class named leaves the email out, that class, its subclass, which shows it, and the options.
  const bounds: [string, AnyClass, new () => object, ClassTransformOptions][] = [
    (() => {
      @Exclude()
      class PublicUser {
        @Expose()
        id: number;
      }
      class User extends PublicUser {
        @Expose()
        email: string;
      }
      return ['with @Exclude() on the class', PublicUser, User, {}];
    })(),
    (() => {
      class PublicUser {
        id: number;

        @Expose({ groups: ['admin'] })
        email?: string;
      }
      class User extends PublicUser {
        @Expose({ groups: ['user'] })
        override email = '';
      }
      return ['by a group', PublicUser, User, { groups: ['user'] }];
    })(),
    (() => {
      class PublicUser {
        id: number;

        @Expose({ until: 2 })
        email?: string;
      }
      class User extends PublicUser {
        @Expose()
        override email = '';
      }
      return ['by a version', PublicUser, User, { version: 2 }];
    })(),
    (() => {
      class PublicUser {
        @Expose()
        id: number;
      }
      class User extends PublicUser {
        @Expose()
        email: string;
      }
      return ["with strategy: 'excludeAll'", PublicUser, User, { strategy: 'excludeAll' }];
    })(),
    (() => {
      class PublicUser {
        @Expose()
        id: number;
      }
      class User extends PublicUser {
        @Expose()
        email: string;
      }
      return ['with excludeExtraneousValues', PublicUser, User, { excludeExtraneousValues: true }];
    })(),
    (() => {
      @Expose()
      class PublicUser {
        id = 0;
      }
      class User extends PublicUser {
        email = '';
      }
      return [
        'with excludeExtraneousValues and @Expose() on the class',
        PublicUser,
        User,
        { excludeExtraneousValues: true },
      ];
    })(),
  ];

  it.each(bounds)('never shows what the class named leaves out %s', async (_rule, named, cls, options) => {
    class Post {
      @Expose()
      @Type(() => named)
      author: unknown;

      @Expose()
      @Type(() => named)
      readers: unknown[];
    }
    const user = (): object => make(cls, { id: 1, email: 'ada@example.com' });
    const post = make(Post, { author: user(), readers: [user()] });

    for (const [, run] of toPlain) {
      expect(await run(post, options)).toEqual({ author: { id: 1 }, readers: [{ id: 1 }] });
      // Where no class is named, the subclass shows more.
      expect(await run(user(), options)).toEqual({ id: 1, email: 'ada@example.com' });
    }
    for (const [, run] of toCopy) {
      expect(await run(post, options)).toStrictEqual(
        make(Post, { author: make(cls, { id: 1 }), readers: [make(cls, { id: 1 })] }),
      );
      expect(await run(user(), options)).toStrictEqual(user());
    }
  });

  it('shows what the class named exposes without declaring it, as a getter, with excludeExtraneousValues', () => {
    @Expose()
    class PublicUser {
      id = 1;

      @Expose()
      get label(): string {
        return `user ${this.id}`;
      }
    }
    class User extends PublicUser {
      email = 'ada@example.com';
    }
    class Post {
      @Expose()
      @Type(() => PublicUser)
      author = new User();
    }

    expect(instanceToPlain(new Post(), { excludeExtraneousValues: true })).toEqual({
      author: { id: 1, label: 'user 1' },
    });
  });

  it('is written as it is without a class when ignoreDecorators skips the decorators of both', () => {
    @Exclude()
    class PublicUser {
      id = 1;
    }
    class User extends PublicUser {
      email = 'ada@example.com';
    }
    class Post {
      @Type(() => PublicUser)
      author = new User();
    }

    expect(instanceToPlain(new Post(), { ignoreDecorators: true })).toEqual({
      author: { id: 1, email: 'ada@example.com' },
    });
    expect(instanceToPlain(new Post())).toEqual({ author: {} });
  });
});

describe('an instance of a class that has nothing to do with the one that its place names', () => {
  class User {
    id: number;
    email: string;

    @Expose({ name: 'full_name' })
    name: string;
  }
  @Exclude()
  class UserDto {
    @Expose()
    id: number;

    @Expose({ name: 'display_name' })
    name: string;
  }
  class Post {
    @Type(() => UserDto)
    author: unknown;

    @Type(() => UserDto)
    readers: unknown[];
  }
  const user = (): User => make(User, { id: 1, email: 'ada@example.com', name: 'Ada' });
  const post = make(Post, { author: user(), readers: [user()] });

  it.each(toPlain)('%s writes it with the decorators of the class named', async (_name, run) => {
    const written = { id: 1, display_name: 'Ada' };

    expect(await run(post)).toEqual({ author: written, readers: [written] });
  });

  it.each(toCopy)('%s gives an instance of the class named', async (_name, run) => {
    const dto = make(UserDto, { id: 1, name: 'Ada' });

    expect(await run(post)).toStrictEqual(make(Post, { author: dto, readers: [dto] }));
  });
});

describe('a place that names no class', () => {
  class User {
    @Expose({ name: 'full_name' })
    name: string;

    @Exclude({ toPlainOnly: true })
    password: string;
  }
  const user = (): User => make(User, { name: 'Ada', password: 'secret' });

  // Object is the class of data, and the others are of values that are no objects with properties.
  const types: [string, unknown][] = [
    ['Object', Object],
    ['String', String],
    ['Number', Number],
    ['Boolean', Boolean],
    ['BigInt', BigInt],
    ['Symbol', Symbol],
    ['Date', Date],
    ['URL', URL],
    ['Array', Array],
    ['Set', Set],
    ['a type function that gives nothing', undefined],
    ['a type function that gives text', 'User'],
    ['a type function that gives null', null],
  ];

  it.each([...types, ['Map', Map]])('leaves the instance its own class: %s', async (_name, type) => {
    class Post {
      @Type(() => type as never)
      author: unknown;
    }
    const post = make(Post, { author: user() });

    for (const [, run] of toPlain) expect(await run(post)).toEqual({ author: { full_name: 'Ada' } });
    for (const [, run] of toCopy) expect(((await run(post)) as Post).author).toStrictEqual(user());
  });

  it.each(types)('leaves a plain object data, for the validation to reject: %s', async (_name, type) => {
    class Post {
      @Type(() => type as never)
      author: unknown;
    }
    const plain = { author: { name: 'Ada', tags: [{}] } };

    expect(plainToInstance(Post, plain).author).toStrictEqual(plain.author);
    expect((await plainToInstanceAsync(Post, plain)).author).toStrictEqual(plain.author);
  });
});

it('an instance whose class inherits from nothing has a class, unlike a plain object', async () => {
  class Bare {
    id = 1;

    @Exclude()
    secret = 's';
  }
  Object.setPrototypeOf(Bare.prototype, null);

  for (const [, run] of toPlain) expect(await run(new Bare())).toEqual({ id: 1 });
  for (const [, run] of toCopy) expect(Object.getPrototypeOf(await run(new Bare()))).toBe(Bare.prototype);
});

describe('plainToInstance and the class of an instance in the plain object', () => {
  class Photo {
    id: number;
  }
  class SecretPhoto extends Photo {
    @Expose()
    secret: string;
  }
  class Album {
    @Type(() => Photo)
    cover: Photo;

    untyped: Photo;

    @Type(() => Object)
    object: unknown;
  }

  it('makes an instance of the class named, or else of its own', async () => {
    class Decorated {
      @Expose()
      id: number;
    }
    const secret = make(SecretPhoto, { id: 1, secret: 's' });
    const plain = { cover: secret, untyped: make(Decorated, { id: 2 }), object: make(Decorated, { id: 3 }) };

    for (const album of [plainToInstance(Album, plain), await plainToInstanceAsync(Album, plain)]) {
      expect(album.cover).toBeInstanceOf(Photo);
      expect(album.cover).not.toBeInstanceOf(SecretPhoto);
      expect(album.untyped).toStrictEqual(plain.untyped);
      expect(album.untyped).not.toBe(plain.untyped);
      expect(album.object).toStrictEqual(plain.object);
      expect(album.object).not.toBe(plain.object);
    }
  });
});

describe('what a subclass adds, where its place names the class that it extends', () => {
  class User {
    id = 1;
  }
  class Staff extends User {
    team = 'a';

    @Expose()
    get salary(): number {
      return 5000;
    }

    @Expose()
    describe(): string {
      return 'private';
    }
  }
  class Post {
    @Type(() => User)
    author: User = new Staff();

    @Type(() => Staff)
    editor: User = new Staff();
  }

  it.each(toPlain)('goes out of %s when it is a field, never a getter or a method', async (_name, run) => {
    expect(await run(new Post())).toEqual({
      author: { id: 1, team: 'a' },
      editor: { id: 1, team: 'a', salary: 5000, describe: 'private' },
    });
  });

  it.each(toCopy)('comes along in the copy that %s makes, accessors included', async (_name, run) => {
    class Account extends User {
      #balance = 0;

      @Expose()
      get balance(): number {
        return this.#balance;
      }
      set balance(value: number) {
        this.#balance = value;
      }
    }
    const post = make(Post, { author: make(Account, { balance: 7 }) });

    expect((await run(post)) as Post).toMatchObject({ author: { id: 1, balance: 7 } });
  });
});
