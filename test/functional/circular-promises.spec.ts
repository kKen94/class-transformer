import {
  Expose,
  instanceToInstance,
  instanceToInstanceAsync,
  instanceToPlain,
  instanceToPlainAsync,
  MaxDepthExceededError,
  plainToInstance,
  plainToInstanceAsync,
  Transform,
  type TransformFnParams,
  Type,
} from '../../src/index';

// A value that leads back to itself through its promises, as the lazy relations of an entity do. Each way through it
// becomes several at the next level, one for each post of the author: a transformation that takes them all fills the
// memory long before the limit of the maxDepth option.

/** Far more relations than a transformation reads up to the limit, and far fewer than all the ways to it. */
const MOST_READS = 3_000;

let reads = 0;

function countRead(): void {
  if (++reads > MOST_READS) throw new Error('The transformation takes every way through the value.');
}

class Author {
  name: string;

  @Type(() => Post)
  posts: Promise<Post[]>;
}

class Post {
  @Type(() => Author)
  author: Promise<Author>;
}

/** An author with three posts, each of which has the author: the entities, or the plain objects of their properties. */
function circular<A extends object>(author: A, makePost: () => object): A {
  const posts = Array.from({ length: 3 }, () => {
    const get = (): Promise<A> => {
      countRead();
      return Promise.resolve(author);
    };
    return Object.defineProperty(makePost(), 'author', { get, enumerable: true });
  });
  return Object.assign(author, { name: 'Ada', posts: Promise.resolve(posts) });
}

const entity = (): Author => circular(new Author(), () => new Post());

/** Waits for every promise in a value, at any depth, and gives the reasons of those that reject. */
async function rejections(value: unknown): Promise<unknown[]> {
  if (value instanceof Promise) {
    try {
      return await rejections(await value);
    } catch (error) {
      return [error];
    }
  }
  if (typeof value !== 'object' || value === null) return [];
  return (await Promise.all(Object.values(value).map(rejections))).flat();
}

describe('a value that leads back to itself through promises', () => {
  beforeEach(() => {
    reads = 0;
  });

  it.each([
    ['instanceToPlainAsync', () => instanceToPlainAsync(entity())],
    ['instanceToInstanceAsync', () => instanceToInstanceAsync(entity())],
    [
      'plainToInstanceAsync',
      () =>
        plainToInstanceAsync(
          Author,
          circular({}, () => ({})),
        ),
    ],
  ])('makes %s fail at the limit of its depth, as one without promises does', async (_name, transform) => {
    await expect(transform()).rejects.toThrow(MaxDepthExceededError);
    expect(reads).toBeLessThan(200);
  });

  it('fails at the limit too when functions give the promises, some later than others', async () => {
    class Folder {
      @Type(() => Folder)
      @Transform(async ({ value }) => {
        countRead();
        for (let turn = 0; turn < 5; turn++) await Promise.resolve();
        return value;
      })
      folders: Folder[];
    }
    const folder = new Folder();
    folder.folders = [folder, folder, folder];

    await expect(instanceToPlainAsync(folder)).rejects.toThrow(MaxDepthExceededError);
    expect(reads).toBeLessThan(2_000);
  });

  it('ends at the limit too when each relation loads new objects, with work that takes its time', async () => {
    let loads = 0;
    /** The query of a lazy relation: far fewer reach the limit than the ways to it, about 3 to the power of 32. */
    const load = <T>(cls: new () => T, count: number): Promise<T[]> => {
      if (++loads > 50_000) throw new Error('The transformation loads without end.');
      return new Promise(resolve => setImmediate(() => resolve(Array.from({ length: count }, () => new cls()))));
    };
    class LazyAuthor {
      @Expose()
      get posts(): Promise<LazyPost[]> {
        return load(LazyPost, 3);
      }
    }
    class LazyPost {
      @Expose()
      get authors(): Promise<LazyAuthor[]> {
        return load(LazyAuthor, 1);
      }
    }

    await expect(instanceToPlainAsync(new LazyAuthor())).rejects.toThrow(MaxDepthExceededError);
  });

  it('gives promises that end in the sync functions, which reject past the limit', async () => {
    const errors = await rejections(instanceToPlain(entity()));

    expect(errors).not.toHaveLength(0);
    for (const error of errors) expect(error).toBeInstanceOf(MaxDepthExceededError);
    expect(reads).toBeLessThan(200);
  });

  // Jest fails a test in which a rejection goes unhandled: a server would stop.
  it('leaves no rejection unhandled in the sync functions, when nobody reads the promises', async () => {
    expect(JSON.stringify(instanceToPlain(entity()))).toBe('{"name":"Ada","posts":{}}');
    await new Promise(resolve => setTimeout(resolve, 20));
  });

  it('leaves alone, in the sync functions, the other promises of an object that a relation leads back to', async () => {
    class Photo {
      url: string;
    }
    class Profile {
      @Type(() => Photo)
      cover: Promise<Photo>;

      @Type(() => User)
      user: Promise<User>;

      @Type(() => Photo)
      photo: Promise<Photo>;
    }
    class User {
      @Type(() => Profile)
      profile: Promise<Profile>;
    }
    const user = new User();
    const cover = new Promise<Photo>(resolve => setTimeout(() => resolve({ url: 'cover.jpg' }), 5));
    const photo = Promise.resolve({ url: 'photo.jpg' });
    user.profile = Promise.resolve(Object.assign(new Profile(), { cover, user: Promise.resolve(user), photo }));

    const plain = (await instanceToPlain(user).profile) as Record<string, Promise<unknown>>;
    const copy = await instanceToInstance(user).profile;

    // One comes after the relation and has settled, the other comes before it and settles after the limit.
    await expect(plain.photo).resolves.toEqual({ url: 'photo.jpg' });
    await expect(plain.cover).resolves.toEqual({ url: 'cover.jpg' });
    await expect(copy.photo).resolves.toBeInstanceOf(Photo);
    await expect(copy.cover).resolves.toBeInstanceOf(Photo);
  });

  it('leaves no rejection unhandled in the sync functions when an async toJSON() leads back to its object', async () => {
    const seen: unknown[] = [];
    const see = (reason: unknown): void => {
      seen.push(reason);
    };
    class Document {
      toJSON(): Promise<unknown> {
        return Promise.resolve({ related: Promise.resolve(this) });
      }
    }
    process.on('unhandledRejection', see);

    const { doc } = instanceToPlain({ doc: new Document() });
    await new Promise(resolve => setTimeout(resolve, 20));
    process.off('unhandledRejection', see);

    expect(seen).toEqual([]);
    expect(await rejections(doc)).toEqual([expect.any(MaxDepthExceededError)]);
  });

  it('leaves the other promises of the value alone in the sync functions', async () => {
    const plain = instanceToPlain({ author: entity(), draft: Promise.resolve({ tags: [Promise.resolve('new')] }) });
    const draft = (await plain.draft) as { tags: Promise<string>[] };

    expect(await rejections(plain.author)).not.toHaveLength(0);
    await expect(draft.tags[0]).resolves.toBe('new');
  });
});

describe('the values of several promises', () => {
  it('come to the functions in the order in which the promises settle', async () => {
    const seen: unknown[] = [];
    class Item {
      @Transform(({ value }) => {
        seen.push(value);
        return value;
      })
      id: Promise<number>;
    }
    const later = new Promise<number>(resolve => setTimeout(() => resolve(0), 5));
    const items = [later, ...[1, 2, 3, 4].map(id => Promise.resolve(id))];

    const plain = await instanceToPlainAsync(items.map(id => Object.assign(new Item(), { id })));

    expect(seen).toEqual([1, 2, 3, 4, 0]);
    expect(plain).toEqual([{ id: 0 }, { id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }]);
  });

  it('come for a list of any length, through what waits for them', async () => {
    class Photo {
      url: string | Promise<string>;
    }
    class Album {
      @Type(() => Photo)
      @Transform(({ value }: TransformFnParams<Photo>) => value.url)
      cover: Photo | string;
    }
    const plain = Array.from({ length: 1_500 }, (_, id) => ({ cover: { url: Promise.resolve(`${id}.jpg`) } }));

    const albums = await plainToInstanceAsync(Album, plain);

    expect(albums).toHaveLength(1_500);
    expect(albums.at(-1)).toEqual({ cover: '1499.jpg' });
  });

  it('come in the sync functions whatever the others do, many that never settle too', async () => {
    const silent = Array.from({ length: 1_500 }, () => new Promise(() => undefined));

    const { name } = instanceToPlain({ silent, name: Promise.resolve('Ada') });

    await expect(name).resolves.toBe('Ada');
  });

  it('come to no function once one has thrown', async () => {
    const run = jest.fn(({ value }: TransformFnParams) => value);
    class Draft {
      @Transform(() => {
        throw new Error('no');
      })
      title: string;

      @Transform(run)
      text: string;
    }

    const plain = { title: Promise.resolve('Rome'), text: Promise.resolve('') };
    await expect(plainToInstanceAsync(Draft, plain)).rejects.toThrow('no');

    expect(run).not.toHaveBeenCalled();
  });

  it('have each its own outcome in the sync functions: one that a function refuses leaves the others alone', async () => {
    class Tag {
      @Transform(({ value }: TransformFnParams) => {
        if (value === 'bad') throw new Error('no');
        return value;
      })
      name: string;
    }
    class Draft {
      @Type(() => Tag)
      tags: Promise<Tag>[];
    }
    class Page {
      @Type(() => Draft)
      draft: Promise<Draft>;
    }
    const tags = ['bad', 'new'].map(name => Promise.resolve({ name }));

    const {
      tags: [refused, taken],
    } = await plainToInstance(Page, { draft: Promise.resolve({ tags }) }).draft;

    await expect(refused).rejects.toThrow('no');
    await expect(taken).resolves.toEqual({ name: 'new' });
  });
});
