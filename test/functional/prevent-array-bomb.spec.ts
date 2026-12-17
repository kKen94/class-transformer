import 'reflect-metadata';
import { plainToInstance, Type } from '../../src/index';
import { defaultMetadataStorage } from '../../src/metadata/default-metadata-storage';

describe('Prevent array bomb when used with other packages', () => {
  it('should not convert specially crafted evil JS object to array', () => {
    defaultMetadataStorage.clear();

    class TestClass {
      readonly categories!: string[];
    }

    /**
     * We use the prototype of values to guess what is the type of the property. This behavior can be used
     * to pass a specially crafted array like object what would be transformed into an array.
     *
     * Because arrays are numerically indexed, specifying a big enough numerical property as key
     * would cause other libraries to iterate over each (undefined) element until the specified value is reached.
     * This can be used to cause denial-of-service attacks.
     *
     * An example of such scenario is the following:
     *
     * ```ts
     * class TestClass {
     *   @IsArray()
     *   @IsString({ each: true })
     *   readonly categories!: string[];
     * }
     * ```
     *
     * Using the above class definition with class-validator and receiving the following specially crafted payload without
     * the correct protection in place:
     *
     * `{ '9007199254740990': '9007199254740990', __proto__: [] };`
     *
     * would result in the creation of an array with length of 9007199254740991 (MAX_SAFE_INTEGER) looking like this:
     *
     * `[ <9007199254740989 empty elements>, 9007199254740990 ]`
     *
     * Iterating over this array would take significant time and cause the server to become unresponsive.
     */

    const evilObject = { '100000000': '100000000', __proto__: [] };
    const result = plainToInstance(TestClass, { categories: evilObject });

    expect(Array.isArray(result.categories)).toBe(false);
    expect(result.categories).toEqual({ '100000000': '100000000' });
  });
});

// A class that makes collections, Array, Set or a subclass of them, is filled only by an array or a Set: any other
// object becomes a plain object, so that 30 bytes cannot turn into an array of 4294967295 elements.
describe('Prevent array bomb when the type of a property is a collection', () => {
  class Tags extends Array<string> {}

  const evil = { '4294967294': 'x' };

  it.each([
    ['Array', Array],
    ['a subclass of Array', Tags],
    ['Set', Set],
  ])('@Type(() => %s) does not make a collection of an object', (_name, collection) => {
    class Post {
      @Type(() => collection)
      tags: string[];
    }

    const post = plainToInstance(Post, { tags: evil });

    expect(Array.isArray(post.tags)).toBe(false);
    expect(post.tags).not.toBeInstanceOf(Set);
    expect(post.tags).toEqual(evil);
  });

  it.each([
    ['Array', Array],
    ['a subclass of Array', Tags],
    ['Set', Set],
  ])('targetMaps with %s does not make a collection of an object', (_name, collection) => {
    class Post {
      tags: string[];
      title: object;
    }

    const targetMaps = [{ target: Post, properties: { tags: collection } }];
    const post = plainToInstance(Post, { tags: evil, title: evil }, { targetMaps });

    expect(Array.isArray(post.tags)).toBe(false);
    expect(post.tags).toEqual(evil);
    expect(post.title).toEqual(evil);
  });

  it('does not make a collection of an object in an array', () => {
    class Grid {
      @Type(() => Array)
      rows: string[][];
    }

    const grid = plainToInstance(Grid, { rows: [['a'], evil] });

    expect(grid.rows).toHaveLength(2);
    expect(grid.rows[0]).toEqual(['a']);
    expect(Array.isArray(grid.rows[1])).toBe(false);
    expect(grid.rows[1]).toEqual(evil);
  });

  it('does not make a collection of an object given as the value itself', () => {
    const result: unknown = plainToInstance(Tags, evil);

    expect(Array.isArray(result)).toBe(false);
    expect(result).toEqual(evil);
  });

  it('transforms an object given for a collection of instances as one element, never as a collection', () => {
    class Photo {
      title: string;
    }

    class Album {
      @Type(() => Photo)
      photos: Photo[];

      @Type(() => Photo, { collection: Set })
      photoSet: Set<Photo>;

      @Type(() => Photo, { collection: Tags })
      photoTags: Tags;
    }

    const album = plainToInstance(Album, { photos: evil, photoSet: evil, photoTags: evil });

    for (const value of [album.photos, album.photoSet, album.photoTags]) {
      expect(value).toBeInstanceOf(Photo);
      expect(value).toMatchObject(evil);
    }
  });
});
