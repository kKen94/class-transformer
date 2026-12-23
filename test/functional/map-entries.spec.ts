import {
  ClassTransformer,
  Discriminator,
  type DiscriminatorError,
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

class Photo {
  id: number;

  @Exclude()
  secret: string;
}

function photo(id: number): Photo {
  return Object.assign(new Photo(), { id, secret: 'hidden' });
}

/** A Map with keys of several types, and values that are numbers, plain objects and instances. */
function mixedMap(): Map<unknown, unknown> {
  return new Map<unknown, unknown>([
    ['a', 1],
    ['b', { c: 2 }],
    ['photo', photo(7)],
    [1, 'number key'],
    [true, 'boolean key'],
  ]);
}

const plainOfMixedMap = { a: 1, b: { c: 2 }, photo: { id: 7 }, '1': 'number key', true: 'boolean key' };

// The keys of a Map are data: the transformation keeps every entry, transforms each value as an element of an array,
// and never takes a key for a property of the class of the values.
describe('the entries of a Map', () => {
  describe('given to the transformation itself', () => {
    it.each([
      ['instanceToPlain', (map: unknown): unknown => instanceToPlain(map)],
      ['ClassTransformer.instanceToPlain', (map: unknown): unknown => new ClassTransformer().instanceToPlain(map)],
    ])('%s makes a plain object of them', (_name, transform) => {
      const plain = transform(mixedMap());

      expect(plain).toEqual(plainOfMixedMap);
      expect(Object.getPrototypeOf(plain)).toBe(Object.prototype);
    });

    it.each([
      ['instanceToInstance', (map: Map<unknown, unknown>): unknown => instanceToInstance(map)],
      [
        'ClassTransformer.instanceToInstance',
        (map: Map<unknown, unknown>): unknown => new ClassTransformer().instanceToInstance(map),
      ],
    ])('%s copies them into a new Map, with their keys', (_name, transform) => {
      const map = mixedMap();
      const copy = transform(map) as Map<unknown, unknown>;

      expect(copy).toBeInstanceOf(Map);
      expect(copy).not.toBe(map);
      expect([...copy.keys()]).toEqual(['a', 'b', 'photo', 1, true]);
      expect(copy.get('b')).toEqual({ c: 2 });
      expect(copy.get('b')).not.toBe(map.get('b'));
      expect(copy.get('photo')).toBeInstanceOf(Photo);
      expect(copy.get('photo')).toEqual({ id: 7 });
    });

    it('plainToInstance with Map, or a subclass of it, transforms them into a new Map of that class', async () => {
      class Registry extends Map<unknown, unknown> {}

      for (const cls of [Map, Registry]) {
        const map = mixedMap();
        const results = [plainToInstance(cls, map), await plainToInstanceAsync(cls, map)];
        for (const result of results as Map<unknown, unknown>[]) {
          expect(Object.getPrototypeOf(result)).toBe(cls.prototype);
          expect(result).not.toBe(map);
          expect([...result.keys()]).toEqual(['a', 'b', 'photo', 1, true]);
          expect(result.get('b')).toEqual({ c: 2 });
          expect(result.get('b')).not.toBe(map.get('b'));
          expect(result.get('photo')).toBeInstanceOf(Photo);
          expect(result.get('photo')).toEqual({ id: 7 });
        }
      }
    });

    it('plainToInstance with Map makes them of the keys of a plain object, whatever their names', () => {
      const plain = JSON.parse('{ "size": 1, "get": { "a": 2 }, "__proto__": { "b": 3 } }') as object;

      expect(plainToInstance(Map, plain)).toEqual(
        new Map<string, unknown>([
          ['size', 1],
          ['get', { a: 2 }],
          ['__proto__', { b: 3 }],
        ]),
      );
    });

    it('plainToInstance with Map transforms each Map of an array the same way', () => {
      const [first, second] = plainToInstance(Map, [new Map([['a', { b: 1 }]]), { c: 2 }]);

      expect(first).toEqual(new Map([['a', { b: 1 }]]));
      expect(second).toEqual(new Map([['c', 2]]));
    });

    it('leaves out an entry that refers to an object being transformed, which instanceToInstance keeps', async () => {
      const map = new Map<string, unknown>([['leaf', { name: 'leaf' }]]);
      map.set('self', map);
      const options = { enableCircularCheck: true };

      expect(instanceToPlain(map, options)).toEqual({ leaf: { name: 'leaf' } });
      await expect(instanceToPlainAsync(map, options)).resolves.toEqual({ leaf: { name: 'leaf' } });
      const copy = instanceToInstance(map, options);
      expect([...copy.keys()]).toEqual(['leaf', 'self']);
      expect(copy.get('self')).toBe(map);
    });

    it('is the same in the async functions, and for the value of a promise', async () => {
      const transformer = new ClassTransformer();

      await expect(instanceToPlainAsync(mixedMap())).resolves.toEqual(plainOfMixedMap);
      await expect(transformer.instanceToPlainAsync(mixedMap())).resolves.toEqual(plainOfMixedMap);
      await expect(instanceToPlainAsync(Promise.resolve(mixedMap()))).resolves.toEqual(plainOfMixedMap);
      await expect(instanceToPlain(Promise.resolve(mixedMap()))).resolves.toEqual(plainOfMixedMap);

      const copy = await instanceToInstanceAsync(mixedMap());
      expect([...copy.keys()]).toEqual(['a', 'b', 'photo', 1, true]);
      expect(copy.get('photo')).toBeInstanceOf(Photo);
      expect([...(await transformer.instanceToInstanceAsync(mixedMap())).keys()]).toEqual(['a', 'b', 'photo', 1, true]);
    });
  });

  describe('named like the properties of the class of the values', () => {
    class Picture {
      @Transform(({ value }) => (value as string).trim(), { toClassOnly: true })
      @Transform(({ value }) => (value as string).toUpperCase(), { toPlainOnly: true })
      title: string;
    }

    class Album {
      @Type(() => Picture, { collection: Map })
      pictures: Map<string, Picture>;
    }

    function picture(title: string): Picture {
      return Object.assign(new Picture(), { title });
    }

    const plain = { pictures: { title: { title: ' a ' }, beach: { title: ' b ' } } };

    function album(): Album {
      return Object.assign(new Album(), {
        pictures: new Map([
          ['title', picture('a')],
          ['beach', picture('b')],
        ]),
      });
    }

    it('get no @Transform of that class, transforming to a class', async () => {
      const expected = [
        ['title', picture('a')],
        ['beach', picture('b')],
      ];

      expect([...plainToInstance(Album, plain).pictures]).toEqual(expected);
      expect([...(await plainToInstanceAsync(Album, plain)).pictures]).toEqual(expected);
    });

    it('get no @Transform of that class, transforming to a plain object', async () => {
      const expected = { pictures: { title: { title: 'A' }, beach: { title: 'B' } } };

      expect(instanceToPlain(album())).toEqual(expected);
      await expect(instanceToPlainAsync(album())).resolves.toEqual(expected);
    });

    it('get no @Transform of that class, transforming to an instance', async () => {
      expect([...instanceToInstance(album()).pictures.keys()]).toEqual(['title', 'beach']);
      expect((await instanceToInstanceAsync(album())).pictures.get('title')).toEqual(picture('a'));
    });

    it('hold functions as data, never called: a copy has them, and a plain object goes without them', () => {
      const title = jest.fn(() => 'called');
      // A plain object given for a Map holds its entries.
      const holder = Object.assign(new Album(), { pictures: { title } as unknown as Map<string, Picture> });

      expect(instanceToPlain(holder)).toEqual({ pictures: {} });
      expect(instanceToInstance(holder).pictures.get('title')).toBe(title);
      expect(title).not.toHaveBeenCalled();
    });
  });

  describe('whose values have a discriminator', () => {
    class Shape {}

    class Circle extends Shape {
      radius: number;
    }

    class Square extends Shape {
      side: number;
    }

    class Drawing {
      @Type(() => Shape, {
        discriminator: {
          property: 'kind',
          subTypes: [
            { name: 'circle', value: Circle },
            { name: 'square', value: Square },
          ],
        },
        collection: Map,
      })
      shapes: Map<string, Shape>;
    }

    function drawing(): Drawing {
      return Object.assign(new Drawing(), {
        shapes: new Map<string, Shape>([
          ['a', Object.assign(new Circle(), { radius: 1 })],
          ['kind', Object.assign(new Square(), { side: 2 })],
        ]),
      });
    }

    it('give each value the subtype it names, and keep the entry named like the discriminator property', () => {
      const plain = { shapes: { a: { kind: 'circle', radius: 1 }, kind: { kind: 'square', side: 2 } } };
      const snapshot = JSON.stringify(plain);

      const shapes = plainToInstance(Drawing, plain).shapes;

      expect([...shapes.keys()]).toEqual(['a', 'kind']);
      expect(shapes.get('a')).toEqual(Object.assign(new Circle(), { radius: 1 }));
      expect(shapes.get('a')).toBeInstanceOf(Circle);
      expect(shapes.get('kind')).toBeInstanceOf(Square);
      expect(JSON.stringify(plain)).toBe(snapshot);
    });

    it('write the name of the subtype of each value, transforming to a plain object', async () => {
      const expected = { shapes: { a: { radius: 1, kind: 'circle' }, kind: { side: 2, kind: 'square' } } };

      expect(instanceToPlain(drawing())).toEqual(expected);
      await expect(instanceToPlainAsync(drawing())).resolves.toEqual(expected);
    });

    it('copy each value into its class, transforming to an instance', () => {
      const shapes = instanceToInstance(drawing()).shapes;

      expect(shapes.get('a')).toBeInstanceOf(Circle);
      expect(shapes.get('kind')).toEqual(Object.assign(new Square(), { side: 2 }));
    });
  });
});

it('a Map that a @Transform function makes a plain object of keeps its entries, whatever the class of its values', () => {
  @Exclude()
  class Size {
    @Expose()
    width = 1;

    unit = 'cm';
  }
  class Album {
    @Type(() => Size)
    @Transform(({ value }) => Object.fromEntries(value as Map<string, unknown>), { toPlainOnly: true })
    sizes = new Map([['small', new Size()]]);
  }

  expect(instanceToPlain(new Album())).toEqual({ sizes: { small: { width: 1 } } });
});

it('a key of a Map whose text is __proto__ gives the plain object no other prototype', () => {
  const { map } = instanceToPlain({ map: new Map<unknown, unknown>([[['__proto__'], { admin: true }]]) });

  expect(Object.getPrototypeOf(map)).toBe(Object.prototype);
  expect(map).toStrictEqual({});
});

it('a key of a Map that has no text is no trouble to plainToInstance, nor to the path of its errors', () => {
  @Discriminator({ property: 'kind', subTypes: () => [{ name: 'round', value: Round }] })
  class Named {}
  class Round extends Named {}
  class Drawing {
    @Type(() => Named)
    shapes: Map<unknown, unknown>;
  }
  const keys = [Object.create(null) as object, [Symbol('key')], ['a', 'b']];

  const drawing = plainToInstance(Drawing, { shapes: new Map(keys.map(key => [key, { kind: 'round' }])) });
  expect([...drawing.shapes.keys()]).toEqual(keys);
  expect(drawing.shapes.get(keys[0])).toBeInstanceOf(Round);

  const pathOf = (key: unknown): unknown => {
    try {
      return plainToInstance(Drawing, { shapes: new Map([[key, {}]]) });
    } catch (error) {
      return (error as DiscriminatorError).path;
    }
  };
  expect(keys.map(pathOf)).toEqual([
    ['shapes', '[object Object]', 'kind'],
    ['shapes', '[object Array]', 'kind'],
    ['shapes', 'a,b', 'kind'],
  ]);
});
