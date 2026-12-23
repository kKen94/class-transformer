import 'reflect-metadata';
import {
  Exclude,
  Expose,
  instanceToInstance,
  instanceToPlain,
  MaxDepthExceededError,
  plainToInstance,
  snakeCaseNaming,
  Type,
} from '../../src/index';

// A property with `collection: Object` in its @Type holds a record: a plain object whose values all have the type.
// Its values are transformed one by one, as the elements of an array are, and its keys are data that stay as they are.
describe('records', () => {
  class Photo {
    url: string;

    @Exclude({ toPlainOnly: true })
    secret: string;

    get isPublic(): boolean {
      return this.url.startsWith('https:');
    }
  }

  class Album {
    @Type(() => Photo, { collection: Object })
    photos: Record<string, Photo>;
  }

  class Scores {
    @Type(() => Number, { collection: Object })
    byPlayer: Record<string, number>;
  }

  it('makes an instance of the type of each value, transforming to a class', () => {
    const album = plainToInstance(Album, {
      photos: { cover: { url: 'https://a.png', secret: 's' }, back: { url: 'http://b.png' } },
    });

    expect(Object.getPrototypeOf(album.photos)).toBe(Object.prototype);
    expect(Object.keys(album.photos)).toEqual(['cover', 'back']);
    expect(album.photos.cover).toBeInstanceOf(Photo);
    expect(album.photos.cover?.isPublic).toBe(true);
    expect(album.photos.back).toBeInstanceOf(Photo);
    expect(album.photos.back?.isPublic).toBe(false);
  });

  it('transforms each value with its type, transforming to a plain object', () => {
    const photo = Object.assign(new Photo(), { url: 'https://a.png', secret: 's' });
    const album = Object.assign(new Album(), { photos: { cover: photo } });

    expect(instanceToPlain(album)).toEqual({ photos: { cover: { url: 'https://a.png' } } });
  });

  it('copies each value with its type, transforming to an instance', () => {
    const photo = Object.assign(new Photo(), { url: 'https://a.png', secret: 's' });
    const album = Object.assign(new Album(), { photos: { cover: photo } });
    const copy = instanceToInstance(album);

    expect(copy.photos).not.toBe(album.photos);
    expect(copy.photos.cover).toBeInstanceOf(Photo);
    expect(copy.photos.cover).not.toBe(photo);
    expect(copy.photos.cover).toEqual(photo);
  });

  it('applies the strict conversions to each value', () => {
    const scores = plainToInstance(Scores, { byPlayer: { ada: '1e3', bob: ' 1', eve: 7 } });

    expect(scores.byPlayer).toEqual({ ada: 1000, bob: ' 1', eve: 7 });
  });

  it('keeps an empty record, null and undefined', () => {
    expect(plainToInstance(Album, { photos: {} }).photos).toEqual({});
    expect(plainToInstance(Album, { photos: null }).photos).toBeNull();
    expect(plainToInstance(Album, { photos: undefined }, { exposeUnsetFields: true }).photos).toBeUndefined();
  });

  it('transforms a value that is no record as a value without a type, for the validation to reject', () => {
    const fromText = plainToInstance(Album, { photos: 'cover' });
    const list = [{ url: 'https://a.png' }];
    const fromArray = plainToInstance(Album, { photos: list });
    const date = new Date(0);
    const fromDate = plainToInstance(Album, { photos: date });
    const url = new URL('https://a.png');
    const fromURL = plainToInstance(Album, { photos: url });

    expect(fromText.photos).toBe('cover');
    expect(fromArray.photos).toEqual(list);
    expect(fromArray.photos).not.toBe(list);
    expect((fromArray.photos as unknown as object[])[0]).not.toBeInstanceOf(Photo);
    expect(fromDate.photos).toEqual(date);
    expect(fromDate.photos).not.toBe(date);
    expect(fromURL.photos).toBeInstanceOf(URL);
    expect((fromURL.photos as unknown as URL).href).toBe('https://a.png/');
    expect(fromURL.photos).not.toBe(url);
  });

  it('keeps the keys that name members of objects as data, and leaves out __proto__', () => {
    const plain = JSON.parse(
      '{ "photos": { "__proto__": { "url": "x" }, "constructor": { "url": "c" }, "toString": { "url": "t" } } }',
    ) as object;
    const album = plainToInstance(Album, plain);

    expect(Object.getPrototypeOf(album.photos)).toBe(Object.prototype);
    expect(Object.keys(album.photos)).toEqual(['constructor', 'toString']);
    expect(Object.values(album.photos).map(photo => photo instanceof Photo)).toEqual([true, true]);
    expect(Object.hasOwn(album.photos, '__proto__')).toBe(false);
    expect(({} as Record<string, unknown>).url).toBeUndefined();
  });

  it('leaves the record it is given unchanged', () => {
    const photos = Object.freeze({ cover: Object.freeze({ url: 'https://a.png' }) });
    const plain = Object.freeze({ photos });

    expect(() => plainToInstance(Album, plain)).not.toThrow();
    expect(plain.photos).toBe(photos);
    expect(photos).toEqual({ cover: { url: 'https://a.png' } });
  });

  it('keeps the values that are undefined with exposeUnsetFields false, as they are data', () => {
    const scores = plainToInstance(Scores, { byPlayer: { ada: undefined, bob: 2 } }, { exposeUnsetFields: false });

    expect(scores.byPlayer).toEqual({ ada: undefined, bob: 2 });
    expect(Object.keys(scores.byPlayer)).toEqual(['ada', 'bob']);
  });

  it('applies neither the decorators nor the naming policy to the keys of a record', () => {
    class Labels {
      @Expose({ name: 'label_text' })
      labelText: string;
    }
    class Catalog {
      @Type(() => Labels, { collection: Object })
      byLanguage: Record<string, Labels>;
    }
    const catalog = plainToInstance(
      Catalog,
      { by_language: { labelText: { label_text: 'hello' }, _hidden: { label_text: 'x' } } },
      { namingPolicy: snakeCaseNaming, excludePrefixes: ['_'] },
    );

    expect(Object.keys(catalog.byLanguage)).toEqual(['labelText', '_hidden']);
    expect(catalog.byLanguage.labelText).toBeInstanceOf(Labels);
    expect(catalog.byLanguage.labelText?.labelText).toBe('hello');
    expect(instanceToPlain(catalog, { namingPolicy: snakeCaseNaming })).toEqual({
      by_language: { labelText: { label_text: 'hello' }, _hidden: { label_text: 'x' } },
    });
  });

  it('gives each value of a record with a discriminator its subtype', () => {
    abstract class Shape {
      label: string;
    }
    class Circle extends Shape {
      radius: number;
    }
    class Square extends Shape {
      side: number;
    }
    const discriminator = {
      property: 'kind',
      subTypes: [
        { value: Circle, name: 'circle' },
        { value: Square, name: 'square' },
      ],
    };
    class Board {
      @Type(() => Shape, { discriminator, collection: Object })
      shapes: Record<string, Shape>;
    }
    const plain = { shapes: { a: { kind: 'circle', radius: 1 }, b: { kind: 'square', side: 2 }, c: 'none' } };
    const board = plainToInstance(Board, plain);

    expect(board.shapes.a).toBeInstanceOf(Circle);
    expect(board.shapes.b).toBeInstanceOf(Square);
    expect(board.shapes.c).toBe('none');
    expect(board.shapes.a).not.toHaveProperty('kind');
    expect(plain.shapes.a).toEqual({ kind: 'circle', radius: 1 });
    expect(instanceToPlain(board)).toEqual(plain);
  });

  it('counts a record as a level of maxDepth', () => {
    expect(() => plainToInstance(Album, { photos: { cover: { url: 'x' } } }, { maxDepth: 3 })).not.toThrow();
    expect(() => plainToInstance(Album, { photos: { cover: { url: 'x' } } }, { maxDepth: 2 })).toThrow(
      MaxDepthExceededError,
    );
  });

  it('leaves out a value that refers to an object being transformed, with enableCircularCheck', () => {
    class Node {
      name: string;

      @Type(() => Node, { collection: Object })
      links: Record<string, Node>;
    }
    const node = Object.assign(new Node(), { name: 'a', links: {} });
    const other = Object.assign(new Node(), { name: 'b', links: {} });
    node.links.self = node;
    node.links.other = other;

    expect(instanceToPlain(node, { enableCircularCheck: true })).toEqual({
      name: 'a',
      links: { other: { name: 'b', links: {} } },
    });
    const copy = instanceToInstance(node, { enableCircularCheck: true });
    expect(copy.links.self).toBe(node);
    expect(copy.links.other).toBeInstanceOf(Node);
  });

  it('makes no record of a property without the option, whatever its declared type', () => {
    class Gallery {
      @Type(() => Photo)
      photos: Record<string, Photo>;
    }
    const gallery = plainToInstance(Gallery, { photos: { cover: { url: 'https://a.png' } } });

    expect(gallery.photos).toBeInstanceOf(Photo);
    expect(gallery.photos.cover).toEqual({ url: 'https://a.png' });
  });
});

it('a value that is no object stays as it is where a record is expected, for the validation to reject', () => {
  class Report {
    @Type(() => Number, { collection: Object })
    scores: unknown;
  }

  expect(plainToInstance(Report, { scores: '5' }).scores).toBe('5');
  expect(plainToInstance(Report, { scores: { a: '5' } }).scores).toEqual({ a: 5 });
});
