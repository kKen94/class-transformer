import {
  type ClassTransformOptions,
  Discriminator,
  Exclude,
  Expose,
  instanceToInstance,
  instanceToInstanceAsync,
  instanceToPlain,
  instanceToPlainAsync,
  MaxDepthExceededError,
  plainToInstance,
  plainToInstanceAsync,
  Transform,
  Type,
  type TypeFunction,
  type TypeHelpOptions,
} from '../../src/index';

/** Makes an instance with the properties given, which its class declares without values. */
function make<T extends object>(cls: new () => T, properties: object = {}): T {
  return Object.assign(new cls(), properties);
}

class Text {
  text: string;

  @Exclude({ toPlainOnly: true })
  draft: string;
}

class Image {
  url: string;

  @Exclude({ toPlainOnly: true })
  bucket: string;
}

/** Tells an image by its shape: the value is input, which may be of any type. */
const isImage = (value: unknown): boolean => typeof value === 'object' && value !== null && 'url' in value;

const typeOfBlock: TypeFunction = ({ value }) => (isImage(value) ? Image : Text);

const text = { text: 'a' };
const image = { url: 'b.jpg' };

// A type function that reads the value chooses a class for each element of a collection. One that does not names one
// class for all of them, and is asked once.
describe('a type function that reads the value', () => {
  class Page {
    @Type(typeOfBlock)
    main: Text | Image;

    @Type(typeOfBlock)
    list: (Text | Image)[];

    @Type(typeOfBlock)
    nested: (Text | Image)[][];

    @Type(typeOfBlock, { collection: Set })
    set: Set<Text | Image>;

    @Type(typeOfBlock, { collection: Map })
    map: Map<string, Text | Image>;

    @Type(typeOfBlock, { collection: Object })
    record: Record<string, Text | Image>;
  }
  const plain = {
    main: image,
    list: [text, image, text],
    nested: [[], [image, text], [text]],
    set: [image, text],
    map: { a: text, b: image },
    record: { a: image, b: text },
  };
  const [t, i] = [make(Text, text), make(Image, image)];
  const page = make(Page, {
    main: i,
    list: [t, i, t],
    nested: [[], [i, t], [t]],
    set: new Set([i, t]),
    map: new Map<string, Text | Image>([
      ['a', t],
      ['b', i],
    ]),
    record: { a: i, b: t },
  });

  it('chooses the class of a value, and of each element of a collection, in plainToInstance', async () => {
    expect(plainToInstance(Page, plain)).toStrictEqual(page);
    expect(await plainToInstanceAsync(Page, plain)).toStrictEqual(page);
  });

  it('does so in instanceToPlain and in instanceToInstance too, for the plain objects in the instances', async () => {
    const holder = make(Page, { list: [make(Text, { text: 'a', draft: 'x' }), { url: 'b.jpg', bucket: 'y' }] });

    for (const result of [instanceToPlain(holder), await instanceToPlainAsync(holder)]) {
      expect(result).toEqual({ list: [text, image] });
    }
    for (const copy of [instanceToInstance(holder), await instanceToInstanceAsync(holder)]) {
      expect(copy.list).toStrictEqual([
        make(Text, { text: 'a', draft: 'x' }),
        make(Image, { url: 'b.jpg', bucket: 'y' }),
      ]);
    }
  });

  it('converts text and numbers with the class that it chooses for each', () => {
    class Reading {
      @Type(({ value }) => (typeof value === 'number' ? Date : Number))
      values: unknown[];
    }

    expect(plainToInstance(Reading, { values: ['1', 0, 'x', '2.5', null] }).values).toEqual([
      1,
      new Date(0),
      'x',
      2.5,
      null,
    ]);
  });

  it('leaves the values for which it gives no class without a type', () => {
    class Holder {
      @Type(({ value }) => (isImage(value) ? Image : (undefined as never)))
      blocks: unknown[];
    }

    expect(plainToInstance(Holder, { blocks: [text, image, '1'] }).blocks).toStrictEqual([text, i, '1']);
  });

  it('may choose a class with @Discriminator(), whose subtype each value then names', () => {
    @Discriminator({ property: 'kind', subTypes: () => [{ name: 'circle', value: Circle }] })
    class Shape {}
    class Circle extends Shape {}
    class Board {
      @Type(({ value }) => (isImage(value) ? Image : Shape))
      items: unknown[];
    }

    expect(plainToInstance(Board, { items: [{ kind: 'circle' }, image] }).items).toStrictEqual([new Circle(), i]);
    expect(() => plainToInstance(Board, { items: [image, {}] })).toThrow('items[1].kind must be one of');
  });

  it('is asked with what the @Transform functions made of the value, in instanceToPlain', () => {
    const asked: unknown[] = [];
    class Holder {
      @Type(({ value }) => {
        asked.push(value);
        return Text;
      })
      @Transform(({ value }) => [`${String(value)}!`], { toPlainOnly: true })
      block = 'a';
    }

    instanceToPlain(new Holder());

    expect(asked).toEqual(['a!']);
  });

  it('is asked with what a promise resolves to', async () => {
    const asked: unknown[] = [];
    class Holder {
      @Type(({ value }) => {
        asked.push(value);
        return isImage(value) ? Image : Text;
      })
      blocks: unknown;
    }
    const later = (value: unknown): Promise<unknown> => Promise.resolve(value);

    const holder = await plainToInstanceAsync(Holder, { blocks: later([later(image), text, later(text)]) });
    expect(holder.blocks).toStrictEqual([i, t, t]);
    expect(asked).toEqual([text, image]);

    asked.length = 0;
    const { blocks } = plainToInstance(Holder, { blocks: later(image) });
    expect(asked).toEqual([]);
    expect(await blocks).toStrictEqual(i);
  });
});

describe('what a type function is asked', () => {
  /** A type function that names one class, and one that reads the value, each counting its calls. */
  const makeFunctions = () => ({
    naming: jest.fn(() => Text),
    reading: jest.fn(({ value }: TypeHelpOptions) => (isImage(value) ? Image : Text)),
  });

  it.each<[string, unknown, string]>([
    ['a class', Image, 'Image'],
    ['a class without a name', (() => class {})(), 'Photo'],
    ['a constructor of the language', Number, 'Number'],
  ])('is no function when it is %s, which the decorator refuses', (_name, given, name) => {
    const apply = (): unknown => {
      class Page {
        @Type(given as TypeFunction)
        block: unknown;
      }
      return Page;
    };

    expect(apply).toThrow(
      new TypeError(
        `@Type() on block takes a function that returns the class, not the class itself: @Type(() => ${name}).`,
      ),
    );
  });

  it('may be a function of any kind', () => {
    class Page {
      @Type(function () {
        return Image;
      })
      block: Image;
    }

    expect(plainToInstance(Page, { block: { ...image } }).block).toBeInstanceOf(Image);
  });

  it('is asked once for the property when it does not read the value, else for each element', () => {
    const { naming, reading } = makeFunctions();
    class Page {
      @Type(naming)
      named: Text[];

      @Type(reading)
      read: (Text | Image)[];

      @Type(reading, { collection: Map })
      map: Map<string, Text | Image>;
    }
    const blocks = [{ ...text }, image, null, 'c', { ...text }];
    const valuesRead = (): unknown[] => reading.mock.calls.map(([options]) => options.value);

    plainToInstance(Page, { named: blocks, read: blocks });

    expect(naming).toHaveBeenCalledTimes(1);
    // The null is no element to show.
    expect(valuesRead()).toEqual([text, image, 'c', text]);
    reading.mockClear();
    // The object that holds the entries of a Map is no element either.
    plainToInstance(Page, { map: { a: image, b: text } });
    expect(valuesRead()).toEqual([image, text]);
  });

  it('gives the object, the new object and the property that have the @Type, and the context, whatever the element', () => {
    const calls: Omit<TypeHelpOptions, 'value'>[] = [];
    class Page {
      @Expose({ name: 'the_blocks' })
      @Type(({ value, object, newObject, property, context }) => {
        calls.push({ object, newObject, property, context });
        return isImage(value) ? Image : Text;
      })
      blocks: unknown[][];
    }
    const plain = { the_blocks: [[text], [image, { ...text }]] };
    const given = { language: 'it' };

    const page = plainToInstance(Page, plain, { context: given });

    expect(calls).toHaveLength(3);
    for (const { object, newObject, property, context } of calls) {
      expect(object).toBe(plain);
      expect(newObject).toBe(page);
      expect(property).toBe('blocks');
      expect(context).toBe(given);
    }
  });

  it('shows the first element of a collection, and in nested ones the first innermost one', () => {
    const shown: unknown[] = [];
    const type: TypeFunction = ({ value }) => {
      shown.push(value);
      return Text;
    };
    class Page {
      @Type(type)
      list: unknown;

      @Type(type, { collection: Map })
      map: unknown;

      @Type(type, { collection: Object })
      record: unknown;
    }
    const firstShown = (plain: object): unknown => {
      shown.length = 0;
      plainToInstance(Page, plain);
      return shown[0];
    };
    const holes: unknown[] = [];
    holes[3] = 'a';

    expect(firstShown({ list: 'a' })).toBe('a');
    expect(firstShown({ list: { a: 'b' } })).toEqual({ a: 'b' });
    expect(firstShown({ list: [null, undefined, 'a', 'b'] })).toBe('a');
    expect(firstShown({ list: holes })).toBe('a');
    expect(firstShown({ list: new Set([null, 'a']) })).toBe('a');
    expect(firstShown({ list: [[], [[], [null]], new Set([new Map([['k', 'a']])]), 'b'] })).toBe('a');
    expect(firstShown({ list: [Promise.resolve('a'), 'b'] })).toBe('b');
    expect(firstShown({ map: { k: null, l: 'a' } })).toBe('a');
    expect(firstShown({ map: new Map([['k', ['a']]]) })).toBe('a');
    expect(firstShown({ record: { k: [], l: ['a'] } })).toBe('a');
  });

  it('is not asked about null and undefined, nor when the @Type has a discriminator', () => {
    const { reading } = makeFunctions();
    class Page {
      @Type(reading)
      block: unknown;

      @Type(reading, { discriminator: { property: 'kind', subTypes: [{ name: 'text', value: Text }] } })
      named: unknown;
    }

    const page = plainToInstance(Page, { block: null, named: [{ kind: 'text' }, 'a'] });
    plainToInstance(Page, { block: undefined });
    instanceToPlain(page);

    expect(page.named).toStrictEqual([new Text(), 'a']);
    expect(reading).not.toHaveBeenCalled();
  });

  it('is asked once about a collection without an element to show, with an undefined value', () => {
    const { naming, reading } = makeFunctions();
    class Page {
      @Type(naming)
      named: unknown;

      @Type(reading)
      read: unknown;

      @Type(() => Buffer)
      bytes: unknown;
    }
    const empty = [[], [], [[null], []]] as const;

    const page = plainToInstance(Page, { named: empty[0], read: empty[2], bytes: [] });

    expect(page).toStrictEqual(make(Page, { named: [], read: [[null], []], bytes: Buffer.alloc(0) }));
    expect(naming).toHaveBeenCalledTimes(1);
    expect(reading.mock.calls.map(([options]) => options.value)).toEqual([undefined]);
  });

  it('may fail for such a collection only after it has read the value', () => {
    const typeOf: TypeFunction = ({ value }) => ((value as Image).url === '' ? Text : Image);
    class Page {
      @Type(typeOf)
      blocks: unknown[];

      @Type(() => {
        throw new Error('No class.');
      })
      broken: unknown[];
    }

    expect(plainToInstance(Page, { blocks: [] })).toStrictEqual(make(Page, { blocks: [] }));
    expect(plainToInstance(Page, { blocks: [image] }).blocks).toStrictEqual([make(Image, image)]);
    expect(() => plainToInstance(Page, { broken: [] })).toThrow('No class.');
    // With an element to show, its error is that of the transformation.
    class Wrong {
      @Type(({ value }) => {
        throw new Error(`No class for ${String(value)}.`);
      })
      blocks: unknown[];
    }
    expect(() => plainToInstance(Wrong, { blocks: ['a'] })).toThrow('No class for a.');
  });

  it('reads the value by its name: a copy of the options does not hold it', () => {
    const { rest, own } = { rest: jest.fn(), own: jest.fn() };
    class Page {
      @Type(({ ...options }) => {
        rest(options);
        return Text;
      })
      copied: unknown[];

      @Type(options => {
        own('value' in options, options.value, options.value);
        return Text;
      })
      read: unknown;
    }

    plainToInstance(Page, { copied: [text, image], read: image });

    expect(rest).toHaveBeenCalledTimes(1);
    expect(rest.mock.calls[0]?.[0]).not.toHaveProperty('value');
    expect(own).toHaveBeenCalledWith(true, image, image);
  });
});

describe('a type function that reads the value, and hostile input', () => {
  class Page {
    @Type(typeOfBlock)
    blocks: unknown[];
  }

  it('is asked about each of many elements in linear time', () => {
    const blocks = Array.from({ length: 100_000 }, (_, index) => (index % 2 === 0 ? { text: 'a' } : { url: 'b' }));

    const page = plainToInstance(Page, { blocks });

    expect(page.blocks[0]).toBeInstanceOf(Text);
    expect(page.blocks.at(-1)).toBeInstanceOf(Image);
  });

  it('looks for the element to show no deeper than maxDepth, and once in each collection', () => {
    let deep: unknown[] = [];
    for (let level = 0; level < 10_000; level++) deep = [deep];
    const ring: unknown[] = [];
    ring.push(ring, ring);

    expect(() => plainToInstance(Page, { blocks: deep })).toThrow(MaxDepthExceededError);
    expect(() => plainToInstance(Page, { blocks: ring })).toThrow(MaxDepthExceededError);
    expect(plainToInstance(Page, { blocks: ring }, { enableCircularCheck: true }).blocks).toEqual([]);
  });

  it.each<[number, ClassTransformOptions]>([
    [60, {}],
    [60, { maxDepth: undefined }],
    [80, { maxDepth: 100 }],
  ])('shows an element nested in %p arrays, with the options %p', (levels, options) => {
    const asked: unknown[] = [];
    class Nested {
      @Type(({ value }) => {
        asked.push(value);
        return Text;
      })
      blocks: unknown;
    }
    const block = { text: 'a' };
    let blocks: unknown = block;
    for (let level = 0; level < levels; level++) blocks = [blocks];

    plainToInstance(Nested, { blocks }, options);

    expect(asked).toEqual([block]);
  });
});
