import 'reflect-metadata';
import { Expose, plainToInstance } from '../../src/index';

// With enableImplicitConversion, the declared type of a property gives its class. A declared Array, Set, Map or
// subclass of Array names the collection, not the class of its elements, which it does not tell.
describe('implicit conversion of a property declared as a collection', () => {
  class Tags extends Array<string> {}

  class Post {
    @Expose()
    items: object[];

    @Expose()
    labels: Set<string>;

    @Expose()
    tags: Tags;

    @Expose()
    counts: Map<string, number>;
  }

  const options = { enableImplicitConversion: true };

  it('keeps the object elements of an array as plain objects', () => {
    const post = plainToInstance(Post, { items: [{ id: 1 }, { id: 2 }] }, options);

    expect(post.items).toEqual([{ id: 1 }, { id: 2 }]);
    expect(Array.isArray(post.items[0])).toBe(false);
    expect(JSON.stringify(post.items)).toBe('[{"id":1},{"id":2}]');
  });

  it('makes a Set of an array, with its elements as they are', () => {
    const post = plainToInstance(Post, { labels: ['a', { b: 1 }] }, options);

    expect(post.labels).toBeInstanceOf(Set);
    expect([...post.labels]).toEqual(['a', { b: 1 }]);
  });

  it('makes the subclass of Array of an array, with its elements as they are', () => {
    const post = plainToInstance(Post, { tags: ['a', { b: 1 }] }, options);

    expect(post.tags).toBeInstanceOf(Tags);
    expect([...post.tags]).toEqual(['a', { b: 1 }]);
  });

  it('makes a Map of an object, with its values as they are', () => {
    const post = plainToInstance(Post, { counts: { a: 1, b: { c: 2 } } }, options);

    expect(post.counts).toBeInstanceOf(Map);
    expect([...post.counts]).toEqual([
      ['a', 1],
      ['b', { c: 2 }],
    ]);
  });

  it.each(['items', 'labels', 'tags'])('does not make the collection of %s from an object', property => {
    const evil = { '4294967294': 'x' };

    const value: unknown = plainToInstance(Post, { [property]: evil }, options)[property as keyof Post];

    expect(Array.isArray(value)).toBe(false);
    expect(value).not.toBeInstanceOf(Set);
    expect(value).toEqual(evil);
  });

  it('takes the entries of a Map for data, which no option that chooses the properties of classes leaves out', () => {
    for (const option of [{ excludeExtraneousValues: true }, { excludePrefixes: ['_'] }]) {
      const post = plainToInstance(Post, { counts: { _a: 1, b: 2 } }, { ...options, ...option });

      expect(post.counts).toEqual(
        new Map([
          ['_a', 1],
          ['b', 2],
        ]),
      );
    }
  });
});
