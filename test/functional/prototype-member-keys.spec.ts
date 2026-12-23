import {
  Discriminator,
  Expose,
  instanceToInstance,
  instanceToPlain,
  plainToInstance,
  plainToInstanceAsync,
  Transform,
  Type,
} from '../../src/index';

// Keys named like the members of Object.prototype or of Map are data: only an instance of a class has members to
// protect, and only __proto__, which would set the prototype of a plain object, is left out of one.
describe('keys named like members of a prototype', () => {
  const memberNames = ['constructor', 'toString', 'valueOf', 'hasOwnProperty', 'size', 'get'];
  const json = `{${[...memberNames, '__proto__'].map(name => `"${name}":"${name} value"`).join(',')}}`;

  class Doc {
    @Type(() => String, { collection: Map })
    labels: Map<string, string>;

    meta: Record<string, unknown>;

    greet(): string {
      return 'hello';
    }

    get title(): string {
      return 'Doc';
    }
  }

  function doc(): Doc {
    return Object.assign(new Doc(), { labels: new Map(Object.entries(JSON.parse(json) as Record<string, string>)) });
  }

  it('plainToInstance keeps every entry of a Map', () => {
    const result = plainToInstance(Doc, { labels: JSON.parse(json) as object });

    expect(result.labels).toBeInstanceOf(Map);
    expect([...result.labels.keys()]).toEqual([...memberNames, '__proto__']);
    expect(result.labels.get('__proto__')).toBe('__proto__ value');
  });

  it('plainToInstance reads the entries of a Map given as a Map', () => {
    const result = plainToInstance(Doc, { labels: doc().labels });

    expect([...result.labels]).toEqual([...doc().labels]);
  });

  it('instanceToInstance keeps every entry of a Map', () => {
    expect([...instanceToInstance(doc()).labels]).toEqual([...doc().labels]);
  });

  it('instanceToPlain keeps every entry of a Map but __proto__, which would set the prototype', () => {
    const labels = (instanceToPlain(doc()) as { labels: object }).labels;

    expect(Object.keys(labels)).toEqual(memberNames);
    expect(Object.getPrototypeOf(labels)).toBe(Object.prototype);
  });

  it.each([
    ['plainToInstance', (value: object) => plainToInstance(Doc, { meta: value }).meta],
    ['instanceToPlain', (value: object) => instanceToPlain({ meta: value }).meta as object],
    ['instanceToInstance', (value: object) => instanceToInstance({ meta: value }).meta],
  ])('%s keeps the keys of a plain object but __proto__, and its prototype', (_name, transform) => {
    const meta = transform(JSON.parse(json) as object);

    expect(Object.keys(meta)).toEqual(memberNames);
    expect(meta).toHaveProperty('toString', 'toString value');
    expect(Object.getPrototypeOf(meta)).toBe(Object.prototype);
  });

  it('plainToInstance keeps the keys of a plain object made with the class Object, but __proto__', () => {
    class Envelope {
      @Type(() => Object)
      data: object;
    }

    const data = plainToInstance(Envelope, { data: JSON.parse(json) as object }).data;
    const root = plainToInstance(Object, JSON.parse(json) as object);

    for (const result of [data, root]) {
      expect(Object.keys(result)).toEqual(memberNames);
      expect(result).toHaveProperty('toString', 'toString value');
      expect(Object.getPrototypeOf(result)).toBe(Object.prototype);
    }
  });

  it('never lets __proto__ set the prototype of a result or of Object.prototype', () => {
    const attack = '{"__proto__":{"polluted":true},"meta":{"__proto__":{"polluted":true}}}';

    const result = plainToInstance(Doc, JSON.parse(attack) as object);
    const plain = instanceToPlain(JSON.parse(attack) as object);

    expect(Object.getPrototypeOf(result)).toBe(Doc.prototype);
    expect(Object.getPrototypeOf(result.meta)).toBe(Object.prototype);
    expect(Object.getPrototypeOf(plain)).toBe(Object.prototype);
    expect(Object.getPrototypeOf(plain.meta)).toBe(Object.prototype);
    expect(({} as { polluted?: boolean }).polluted).toBeUndefined();
  });

  it('plainToInstance still keeps the methods and getters of a class', () => {
    const result = plainToInstance(Doc, { greet: 'text', title: 'text', constructor: 'text' });

    expect(result.greet()).toBe('hello');
    expect(result.title).toBe('Doc');
    expect(result.constructor).toBe(Doc);
  });
});

// Every object inherits the members of Object.prototype: a value that reads one of them was never given.
describe('names that every object inherits', () => {
  const inherited = ['toString', 'valueOf', 'hasOwnProperty', 'constructor', '__proto__'];

  class Labels {
    @Expose({ name: 'toString' })
    text?: unknown;

    @Expose({ name: 'valueOf' })
    value?: unknown;

    @Expose({ name: 'hasOwnProperty' })
    owner?: unknown;

    @Expose({ name: 'constructor' })
    maker?: unknown;

    @Expose({ name: '__proto__' })
    parent?: unknown;
  }

  class Row {
    id = 1;
  }

  const missing = { text: undefined, value: undefined, owner: undefined, maker: undefined, parent: undefined };

  it.each([
    ['a plain object', {}],
    ['an object without a prototype', Object.create(null) as object],
    ['an instance of another class', new Row()],
    ['an instance of a subclass', new (class extends Row {})()],
  ])('are missing in %s', async (_name, value) => {
    const options = { excludeExtraneousValues: true };

    expect({ ...plainToInstance(Labels, value, options) }).toEqual(missing);
    expect({ ...(await plainToInstanceAsync(Labels, value, options)) }).toEqual(missing);
  });

  it('are read when the plain object has them', () => {
    const json = `{${inherited.map(name => `"${name}":"${name} value"`).join(',')}}`;

    expect({ ...plainToInstance(Labels, JSON.parse(json) as object) }).toEqual({
      text: 'toString value',
      value: 'valueOf value',
      owner: 'hasOwnProperty value',
      maker: 'constructor value',
      parent: '__proto__ value',
    });
  });

  it('are read from the getters and the methods of the class of the value', () => {
    class Tag {
      get valueOf(): () => number {
        return () => 7;
      }

      toString(): string {
        return 'tag';
      }
    }

    const { text, value, maker } = plainToInstance(Labels, new Tag());

    expect((text as () => string)()).toBe('tag');
    expect((value as () => number)()).toBe(7);
    expect(maker).toBeUndefined();
  });

  it('leave a property its default, which the functions of @Transform receive', () => {
    const received: unknown[] = [];

    class Settings {
      @Expose({ name: 'toString' })
      format = 'short';
    }

    // A field of this name would be an own property of the instances.
    Expose({ name: 'text' })(Settings.prototype, 'valueOf');
    Transform(({ value }) => {
      received.push(value);
      return value;
    })(Settings.prototype, 'valueOf');

    const settings = plainToInstance(Settings, {});

    expect(settings.format).toBe('short');
    expect(received).toEqual([undefined]);
    expect(settings.valueOf()).toBe(settings);
    expect(Object.hasOwn(settings, 'valueOf')).toBe(false);
  });

  it('are missing in the plain object of an instance that does not have them', () => {
    class Entry {
      id = 1;
    }

    Expose({ name: 'text' })(Entry.prototype, 'valueOf');
    Expose({ path: ['nested', 'text'] })(Entry.prototype, 'toLocaleString');

    expect(instanceToPlain(new Entry(), { exposeUnsetFields: false })).toEqual({ id: 1 });
  });

  it('name no class of a discriminator', () => {
    @Discriminator({ property: 'constructor', subTypes: () => [{ name: 'circle', value: Circle }] })
    abstract class Shape {}

    class Circle extends Shape {
      radius = 1;
    }

    expect(() => plainToInstance(Shape, {})).toThrow('constructor must be one of the following values: circle');
    expect(plainToInstance(Circle, {})).toBeInstanceOf(Circle);
    expect(plainToInstance(Shape, { constructor: 'circle', radius: 2 })).toMatchObject({ radius: 2 });
  });
});
