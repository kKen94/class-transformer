import {
  type AnyClass,
  type ClassConstructor,
  Discriminator,
  Exclude,
  Expose,
  instanceToPlain,
  type MemberDecorator,
  plainToInstance,
  Transform,
  type TransformFnParams,
  Type,
} from '../../src/index';

// What the README says that several decorators or options do together.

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
