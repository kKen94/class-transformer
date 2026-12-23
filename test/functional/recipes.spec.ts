import {
  type AnyClass,
  type ClassConstructor,
  Discriminator,
  Exclude,
  Expose,
  instanceToPlain,
  MaxDepthExceededError,
  type MemberDecorator,
  plainToInstance,
  Transform,
  TransformationError,
  type TransformFnParams,
  Type,
} from '../../src/index';

// What the guides say that several decorators or options do together, and the recipes of docs/recipes.md.

it('@Discriminator called as a function takes the subclasses of other files, once they have loaded', () => {
  abstract class Animal {
    name: string;
  }
  class Dog extends Animal {}
  class Cat extends Animal {}
  Discriminator({
    property: 'type',
    subTypes: [
      { value: Dog, name: 'dog' },
      { value: Cat, name: 'cat' },
    ],
  })(Animal);

  expect(plainToInstance(Animal, { type: 'cat', name: 'Tom' })).toStrictEqual(
    Object.assign(new Cat(), { name: 'Tom' }),
  );
  expect(instanceToPlain(Object.assign(new Dog(), { name: 'Rex' }))).toEqual({ type: 'dog', name: 'Rex' });
});

it('an instance of a subclass that a discriminator does not list shows the fields that it adds, where @Type names the class', () => {
  class Animal {
    @Exclude({ toPlainOnly: true })
    owner = 'Ada';
  }
  class Dog extends Animal {
    @Exclude()
    chip = 'secret';
  }
  class Puppy extends Dog {
    weeks = 3;

    @Expose()
    get age(): number {
      return 1;
    }
  }
  Discriminator({ property: 'type', subTypes: [{ value: Dog, name: 'dog' }] })(Animal);
  class Zoo {
    @Type(() => Animal)
    named: Animal = new Puppy();

    free: Animal = new Puppy();
  }

  expect(instanceToPlain(new Zoo())).toEqual({
    named: { weeks: 3, type: 'dog' },
    free: { weeks: 3, age: 1, type: 'dog' },
  });
});

it('two properties that read one key derive a value of a class wherever the class is', () => {
  class Asset {
    @Expose()
    ref: string;

    @Expose({ name: 'ref', toClassOnly: true })
    @Transform(({ value }) => `https://cdn.example.com/${String(value)}`, { toClassOnly: true })
    url: string;
  }
  class Page {
    @Type(() => Asset)
    cover: Asset;
  }

  const page = plainToInstance(Page, { cover: { ref: 'a.jpg' } });

  expect(page.cover).toEqual({ ref: 'a.jpg', url: 'https://cdn.example.com/a.jpg' });
  expect(instanceToPlain(page)).toEqual({ cover: { ref: 'a.jpg', url: 'https://cdn.example.com/a.jpg' } });
});

it('a decorator of your own shares a conversion between properties', () => {
  class ObjectId {
    readonly #hex: string;

    constructor(hex: string) {
      this.#hex = hex;
    }

    toJSON(): string {
      return this.#hex;
    }
  }
  const ObjectIdProperty = (): MemberDecorator =>
    Transform(({ value }) => (typeof value === 'string' && value.length === 24 ? new ObjectId(value) : value), {
      toClassOnly: true,
    });
  class Post {
    @ObjectIdProperty()
    id: unknown;

    @ObjectIdProperty()
    author: unknown;
  }
  const plain = { id: '65f0c0c0c0c0c0c0c0c0c0c0', author: 'wrong' };

  const post = plainToInstance(Post, plain);

  expect(post.id).toBeInstanceOf(ObjectId);
  expect(post.author).toBe('wrong');
  expect(instanceToPlain(post)).toEqual(plain);
});

it('createInstance makes instances without the values that their class gives', () => {
  class Note {
    @Exclude()
    id = '';

    title = '';
    text = '';
  }
  const createInstance = (cls: AnyClass): object => Object.create(cls.prototype as object) as object;

  const note = plainToInstance(Note, { id: '1', title: 'Rome' }, { createInstance });

  expect(note).toBeInstanceOf(Note);
  expect(Object.entries(note)).toEqual([['title', 'Rome']]);
});

it('a server answers 400 to every TransformationError, with its message', () => {
  class User {
    name: string;

    @Type(() => Object, { discriminator: { property: 'kind', subTypes: [{ name: 'home', value: class Home {} }] } })
    address: object;

    @Transform(() => JSON.parse('{') as unknown)
    settings: unknown;
  }
  const createUser = (body: object): [status: number, answer: object] => {
    try {
      return [201, plainToInstance(User, body, { maxDepth: 2 })];
    } catch (error) {
      if (error instanceof TransformationError) return [400, { detail: error.message }];
      throw error;
    }
  };

  expect(createUser({ name: 'Ada', address: { kind: 'home' } })[0]).toBe(201);
  expect(createUser([{ name: 'Ada' }, 'Grace'])).toEqual([
    400,
    { detail: '[1] must be an object, not a string, to become an instance of User' },
  ]);
  expect(createUser({ address: {} })).toEqual([
    400,
    { detail: 'address.kind must be one of the following values: home' },
  ]);
  expect(createUser({ name: [[1]] })).toEqual([
    400,
    { detail: 'The value is nested more than 2 levels deep, the limit of the maxDepth option.' },
  ]);
  expect(() => createUser({ settings: 1 })).toThrow(SyntaxError);
});

it('a @Transform function refuses a value with a TransformationError, which gets the keys that lead to the value', () => {
  class Trip {
    @Transform(({ value }) => {
      if (typeof value === 'string' && Intl.supportedValuesOf('timeZone').includes(value)) return value;
      throw new TransformationError([], 'must be a time zone');
    })
    timeZone: string;
  }

  expect(plainToInstance(Trip, { timeZone: 'Europe/Rome' })).toEqual({ timeZone: 'Europe/Rome' });
  expect(() => plainToInstance(Trip, [{ timeZone: 'Rome' }])).toThrow('[0].timeZone must be a time zone');
  expect(() => plainToInstance(Trip, { timeZone: 1 })).toThrow('timeZone must be a time zone');
});

it('an error sends what its toJSON or a @Transform function chooses', () => {
  class NotFoundError extends Error {
    override name = 'NotFoundError';

    toJSON(): object {
      return { name: this.name, message: this.message };
    }
  }
  class Job {
    error = new NotFoundError('No such file.');

    @Transform(({ value }: TransformFnParams<Error>) => ({ name: value.name, message: value.message }), {
      toPlainOnly: true,
    })
    cause = new RangeError('Too many.');

    other = new RangeError('Hidden.');
  }

  expect(instanceToPlain(new Job())).toEqual({
    error: { name: 'NotFoundError', message: 'No such file.' },
    cause: { name: 'RangeError', message: 'Too many.' },
    other: {},
  });
});

it('a @Transform function transforms the value of one property with another strategy', () => {
  class Size {
    width = 7;
  }
  class Photo {
    @Expose()
    @Transform(({ value, options }) => instanceToPlain(value, { ...options, strategy: 'exposeAll' }), {
      toPlainOnly: true,
    })
    size = new Size();

    @Expose()
    thumbnail = new Size();
  }

  expect(instanceToPlain(new Photo(), { strategy: 'excludeAll' })).toEqual({ size: { width: 7 }, thumbnail: {} });
});

it('one function chooses the class of a value for the properties and for the caller', () => {
  class Landscape {
    panorama: boolean;
  }
  class Portrait {
    person: string;
  }
  const photoClassOf = (value: unknown): ClassConstructor<Landscape | Portrait> =>
    typeof value === 'object' && value !== null && 'panorama' in value ? Landscape : Portrait;
  class Album {
    @Type(({ value }) => photoClassOf(value))
    photos: (Landscape | Portrait)[];
  }
  const plain = [{ panorama: true }, { person: 'Ada' }];

  const album = plainToInstance(Album, { photos: plain });
  const photos = plain.map(photo => plainToInstance(photoClassOf(photo), photo));

  expect(album.photos.map(photo => photo.constructor)).toEqual([Landscape, Portrait]);
  expect(photos).toStrictEqual(album.photos);
});

describe('the recipes', () => {
  it('JSON.stringify hides what @Exclude hides, with a toJSON that calls instanceToPlain', () => {
    class User {
      name = 'Ada';

      @Exclude()
      password = 'secret';

      toJSON(): object {
        return instanceToPlain(this);
      }
    }

    expect(JSON.stringify({ user: new User() })).toBe('{"user":{"name":"Ada"}}');
    expect(instanceToPlain({ user: new User() })).toEqual({ user: { name: 'Ada' } });
  });

  it('plainToInstance makes the object of an answer from an entity and its relations', () => {
    class Author {
      id = 7;
      name = 'Ada';
      password = 'secret';
    }
    class Post {
      id = 1;
      title = 'Rome';
      author = new Author();
    }
    class AuthorDto {
      @Expose()
      name: string;
    }
    class PostDto {
      @Expose()
      title: string;

      @Expose()
      @Type(() => AuthorDto)
      author: AuthorDto;
    }

    const dto = plainToInstance(PostDto, new Post(), { excludeExtraneousValues: true });

    expect(dto).toStrictEqual(
      Object.assign(new PostDto(), { title: 'Rome', author: Object.assign(new AuthorDto(), { name: 'Ada' }) }),
    );
  });

  it('enableCircularCheck writes entities that refer to each other', () => {
    class Author {
      name = 'Ada';

      @Type(() => Book)
      books: Book[] = [];
    }
    class Book {
      title = 'Notes';

      @Type(() => Author)
      author: Author;
    }
    const author = new Author();
    const book = Object.assign(new Book(), { author });
    author.books.push(book);

    expect(instanceToPlain(author, { enableCircularCheck: true })).toStrictEqual({
      name: 'Ada',
      books: [{ title: 'Notes' }],
    });
    expect(() => instanceToPlain(author)).toThrow(MaxDepthExceededError);
  });

  it('a @Transform function takes the dates without a time, and leaves the others to @Type', () => {
    const startOfDay = (value: unknown): unknown =>
      typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
        ? plainToInstance(Date, `${value}T00:00:00Z`)
        : value;
    class Holiday {
      @Type(() => Date)
      @Transform(({ value }) => startOfDay(value), { toClassOnly: true })
      day: Date;
    }
    const dayOf = (day: unknown): unknown => plainToInstance(Holiday, { day }).day;

    expect(dayOf('2026-12-25')).toEqual(new Date('2026-12-25T00:00:00Z'));
    expect(dayOf('2026-12-25T10:00:00+01:00')).toEqual(new Date('2026-12-25T09:00:00Z'));
    expect(dayOf('2026-12-25T10:00:00')).toBe('2026-12-25T10:00:00');
    expect(dayOf('abc')).toBe('abc');
    expect(dayOf(null)).toBeNull();
  });

  it('plainToInstance makes a class with @Exclude from a document, whatever the document holds', () => {
    class Document {
      _doc: Record<string, unknown>;

      constructor(data: Record<string, unknown>) {
        this._doc = data;
      }

      get _id(): unknown {
        return this._doc._id;
      }

      get name(): unknown {
        return this._doc.name;
      }

      toJSON(): object {
        return this._doc;
      }
    }
    @Exclude()
    class UserDto {
      @Expose({ name: '_id' })
      @Transform(({ value }) => String(value), { toClassOnly: true })
      id: string;

      @Expose()
      name: string;
    }
    const document = new Document({ _id: { toString: () => '65f0' }, name: 'Ada', password: 'secret' });

    const dto = plainToInstance(UserDto, document);

    expect(Object.entries(dto)).toEqual([
      ['id', '65f0'],
      ['name', 'Ada'],
    ]);
  });

  it('exposeUnsetFields tells which properties the client sent', () => {
    class UpdateUser {
      name?: string;
      phone?: string | null;
    }

    const changes = plainToInstance(UpdateUser, { phone: null }, { exposeUnsetFields: false });

    expect(Object.keys(changes)).toEqual(['phone']);
  });

  it('a function makes a page of any class', () => {
    class City {
      name: string;
    }
    function pageOf<T>(itemType: ClassConstructor<T>) {
      class Page {
        total: number;

        @Type(() => itemType)
        items: T[];
      }
      return Page;
    }

    const page = plainToInstance(pageOf(City), { total: 1, items: [{ name: 'Rome' }] });

    expect(page.items[0]).toBeInstanceOf(City);
  });

  it('a @Transform function without @Type receives the value of the plain object', () => {
    class Trip {
      @Transform(({ value }) => (typeof value === 'string' ? value.split(',') : value), { toClassOnly: true })
      stops: string[];
    }

    expect(plainToInstance(Trip, { stops: 'Rome,Naples' }).stops).toEqual(['Rome', 'Naples']);
  });

  it('@Type converts before the @Transform functions, which run from the top one down, wherever it is written', () => {
    const more = ({ value }: TransformFnParams): number => Number(value) + 1;
    const tenfold = ({ value }: TransformFnParams): number => Number(value) * 10;
    const seen: unknown[] = [];
    const see = ({ value }: TransformFnParams): boolean => {
      seen.push(value);
      return false;
    };
    class Price {
      @Transform(more, { toClassOnly: true })
      @Transform(tenfold, { toClassOnly: true })
      @Type(() => Number)
      amount: number;

      @Type(() => Number)
      @Transform(more, { toClassOnly: true })
      @Transform(tenfold, { toClassOnly: true })
      @Exclude({ if: see })
      other: number;
    }

    expect(plainToInstance(Price, { amount: '4', other: '4' })).toEqual({ amount: 50, other: 50 });
    expect(seen).toEqual(['4']);
  });

  it('a decorator of your own trims the strings and leaves the other values', () => {
    const Trim = (): MemberDecorator =>
      Transform(({ value }) => (typeof value === 'string' ? value.trim() : value), { toClassOnly: true });
    class Contact {
      @Trim()
      name: unknown;

      @Trim()
      email: unknown;
    }

    expect(plainToInstance(Contact, { name: ' Ada ', email: 5 })).toEqual({ name: 'Ada', email: 5 });
  });

  it('a @Transform function gives a Map keys that are numbers', () => {
    class Stock {
      @Type(() => Number, { collection: Map })
      @Transform(
        ({ value }) => (value instanceof Map ? new Map([...value].map(([id, n]) => [Number(id), n])) : value),
        {
          toClassOnly: true,
        },
      )
      quantities: Map<number, number>;
    }

    const stock = plainToInstance(Stock, { quantities: { 7: 3 } });

    expect(stock.quantities).toEqual(new Map([[7, 3]]));
    expect(instanceToPlain(stock)).toEqual({ quantities: { 7: 3 } });
  });

  it('keepDiscriminatorProperty gives the instance the name that a rule checks', () => {
    abstract class Shape {
      kind: string;
    }
    class Circle extends Shape {
      radius: number;
    }
    Discriminator({
      property: 'kind',
      keepDiscriminatorProperty: true,
      subTypes: [{ value: Circle, name: 'circle' }],
    })(Shape);

    const circle = plainToInstance(Shape, { kind: 'circle', radius: 2 });

    expect(circle).toStrictEqual(Object.assign(new Circle(), { kind: 'circle', radius: 2 }));
    expect(instanceToPlain(circle)).toEqual({ kind: 'circle', radius: 2 });
  });
});

it('a @Transform function that returns undefined keeps the key, and a condition of @Exclude leaves it out', () => {
  class Note {
    @Transform(() => undefined)
    text = 'Rome';

    @Exclude({ if: () => true })
    draft = 'Naples';
  }

  expect(Object.keys(instanceToPlain(new Note()))).toEqual(['text']);
});
