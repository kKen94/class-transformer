import 'reflect-metadata';
import {
  instanceToInstance,
  instanceToPlain,
  instanceToPlainAsync,
  MaxDepthExceededError,
  plainToInstance,
  Transform,
  type TransformFnParams,
} from '../../src/index';
import { defaultMetadataStorage } from '../../src/metadata/default-metadata-storage';

describe('circular reference problem', () => {
  it('should skip circular reference objects in instanceToPlain operation', () => {
    defaultMetadataStorage.clear();

    class Caption {
      text: string;
    }

    class Photo {
      id: number;
      filename: string;
      user: User;
      users: User[];
      caption: Caption;
    }

    class User {
      id: number;
      firstName: string;
      caption: Caption;
      photos: Photo[];
    }

    const photo1 = new Photo();
    photo1.id = 1;
    photo1.filename = 'me.jpg';

    const photo2 = new Photo();
    photo2.id = 2;
    photo2.filename = 'she.jpg';

    const caption = new Caption();
    caption.text = 'cool photo';

    const user = new User();
    user.caption = caption;
    user.firstName = 'Umed Khudoiberdiev';
    user.photos = [photo1, photo2];

    photo1.user = user;
    photo2.user = user;
    photo1.users = [user];
    photo2.users = [user];

    photo1.caption = caption;
    photo2.caption = caption;

    const plainUser = instanceToPlain(user, { enableCircularCheck: true });
    expect(plainUser).toEqual({
      firstName: 'Umed Khudoiberdiev',
      caption: { text: 'cool photo' },
      photos: [
        {
          id: 1,
          filename: 'me.jpg',
          users: [],
          caption: { text: 'cool photo' },
        },
        {
          id: 2,
          filename: 'she.jpg',
          users: [],
          caption: { text: 'cool photo' },
        },
      ],
    });
  });

  it('should not skip circular reference objects, but handle it correctly in instanceToInstance operation', () => {
    defaultMetadataStorage.clear();

    class Photo {
      id: number;
      filename: string;
      user: User;
      users: User[];
    }

    class User {
      id: number;
      firstName: string;
      photos: Photo[];
    }

    const photo1 = new Photo();
    photo1.id = 1;
    photo1.filename = 'me.jpg';

    const photo2 = new Photo();
    photo2.id = 2;
    photo2.filename = 'she.jpg';

    const user = new User();
    user.firstName = 'Umed Khudoiberdiev';
    user.photos = [photo1, photo2];

    photo1.user = user;
    photo2.user = user;
    photo1.users = [user];
    photo2.users = [user];

    const classUser = instanceToInstance(user, { enableCircularCheck: true });
    expect(classUser).not.toBe(user);
    expect(classUser).toBeInstanceOf(User);
    expect(classUser).toEqual(user);
  });

  describe('enableCircularCheck option', () => {
    class User {
      firstName: string;
      self: User;
    }

    const user = new User();
    user.firstName = 'Umed Khudoiberdiev';
    user.self = user;

    it('enableCircularCheck option is undefined (default): a circular reference stops at the maxDepth limit', () => {
      expect(() => instanceToPlain(user)).toThrow(MaxDepthExceededError);
    });

    it('enableCircularCheck option is true: a circular reference is skipped', () => {
      expect(instanceToPlain(user, { enableCircularCheck: true })).toEqual({ firstName: 'Umed Khudoiberdiev' });
    });

    it('leaves out an object being transformed that a @Transform function returns', async () => {
      class Leaf {
        id = 1;

        @Transform(({ obj }) => obj)
        itself = true;

        @Transform(({ obj }) => [obj, 'a'])
        list = true;
      }
      class AsyncLeaf extends Leaf {
        @Transform(({ obj }) => Promise.resolve(obj))
        later = true;
      }
      const plain = { id: 1, list: ['a'] };

      expect(instanceToPlain(new Leaf(), { enableCircularCheck: true })).toStrictEqual(plain);
      expect(await instanceToPlainAsync(new AsyncLeaf(), { enableCircularCheck: true })).toStrictEqual(plain);
    });
  });

  // An array or a Set that holds itself, or holds an object that holds it, is a circular reference too.
  describe('through arrays and Sets', () => {
    class Folder {
      name: string;
      items: unknown[];
      tags: Set<unknown>;
    }

    function folder(): Folder {
      const value = Object.assign(new Folder(), { name: 'root', items: [] as unknown[], tags: new Set<unknown>() });
      value.items.push(value.items, 'file');
      value.tags.add(value.tags).add('tag');
      return value;
    }

    it('instanceToPlain skips the reference', () => {
      expect(instanceToPlain(folder(), { enableCircularCheck: true })).toEqual({
        name: 'root',
        items: ['file'],
        tags: ['tag'],
      });
    });

    it('instanceToInstance keeps the reference to the original', () => {
      const value = folder();

      const copy = instanceToInstance(value, { enableCircularCheck: true });

      expect(copy.items).not.toBe(value.items);
      expect(copy.items).toEqual([value.items, 'file']);
      expect(copy.items[0]).toBe(value.items);
    });

    it('plainToInstance skips the reference', () => {
      const items: unknown[] = ['file'];
      items.push(items);

      expect(plainToInstance(Folder, { name: 'root', items }, { enableCircularCheck: true })).toEqual({
        name: 'root',
        items: ['file'],
      });
    });

    it('stops at the maxDepth limit without enableCircularCheck', () => {
      expect(() => instanceToPlain(folder())).toThrow(MaxDepthExceededError);
    });
  });
});

it('the functions of a property that the circular check leaves out do not run', () => {
  const run = jest.fn(({ value }: TransformFnParams) => value);
  class Node {
    id: number;

    @Transform(run)
    parent: unknown;
  }
  const plain: Record<string, unknown> = { id: 1 };
  plain.parent = plain;

  expect(plainToInstance(Node, plain, { enableCircularCheck: true })).toStrictEqual(
    Object.assign(new Node(), { id: 1 }),
  );
  expect(run).not.toHaveBeenCalled();
});
