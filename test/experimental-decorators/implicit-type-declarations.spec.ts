import 'reflect-metadata';
import { instanceToInstance, instanceToPlain, plainToInstance, plainToInstanceAsync } from '../../src/index';
import { defaultMetadataStorage } from '../../src/metadata/default-metadata-storage';
import { Discriminator, Expose, Type } from '../../src/decorators';

describe('implicit type conversion', () => {
  it('should run only when enabled', () => {
    defaultMetadataStorage.clear();

    class SimpleExample {
      @Expose()
      readonly implicitTypeNumber: number;

      @Expose()
      readonly implicitTypeString: string;
    }

    const result1: SimpleExample = plainToInstance(
      SimpleExample,
      {
        implicitTypeNumber: '100',
        implicitTypeString: 133123,
      },
      { enableImplicitConversion: true },
    );

    const result2: SimpleExample = plainToInstance(
      SimpleExample,
      {
        implicitTypeNumber: '100',
        implicitTypeString: 133123,
      },
      { enableImplicitConversion: false },
    );

    expect(result1).toEqual({ implicitTypeNumber: 100, implicitTypeString: '133123' });
    expect(result2).toEqual({ implicitTypeNumber: '100', implicitTypeString: 133123 });
  });
});

describe('implicit and explicity type declarations', () => {
  defaultMetadataStorage.clear();

  class Example {
    @Expose()
    readonly implicitTypeViaOtherDecorator: Date;

    @Type()
    readonly implicitTypeViaEmptyTypeDecorator: number;

    @Type(() => String)
    readonly explicitType: string;
  }

  const result: Example = plainToInstance(
    Example,
    {
      implicitTypeViaOtherDecorator: '2018-12-24T12:00:00Z',
      implicitTypeViaEmptyTypeDecorator: '100',
      explicitType: 100,
    },
    { enableImplicitConversion: true },
  );

  it('should use implicitly defined design:type to convert value when no @Type decorator is used', () => {
    expect(result.implicitTypeViaOtherDecorator).toBeInstanceOf(Date);
    expect(result.implicitTypeViaOtherDecorator.getTime()).toEqual(new Date('2018-12-24T12:00:00Z').getTime());
  });

  it('should use implicitly defined design:type to convert value when empty @Type() decorator is used', () => {
    expect(typeof result.implicitTypeViaEmptyTypeDecorator).toBe('number');
    expect(result.implicitTypeViaEmptyTypeDecorator).toEqual(100);
  });

  it('should use explicitly defined type when @Type(() => Construtable) decorator is used', () => {
    expect(typeof result.explicitType).toBe('string');
    expect(result.explicitType).toEqual('100');
  });
});

describe('plainToInstance transforms built-in primitive types properly', () => {
  defaultMetadataStorage.clear();

  class Example {
    @Type()
    date: Date;

    @Type()
    string: string;

    @Type()
    string2: string;

    @Type()
    number: number;

    @Type()
    number2: number;

    @Type()
    boolean: boolean;

    @Type()
    boolean2: boolean;
  }

  const result: Example = plainToInstance(
    Example,
    {
      date: '2018-12-24T12:00:00Z',
      string: '100',
      string2: 100,
      number: '100',
      number2: 100,
      boolean: 1,
      boolean2: 0,
    },
    { enableImplicitConversion: true },
  );

  it('should recognize and convert to Date', () => {
    expect(result.date).toBeInstanceOf(Date);
    expect(result.date.getTime()).toEqual(new Date('2018-12-24T12:00:00Z').getTime());
  });

  it('should recognize and convert to string', () => {
    expect(typeof result.string).toBe('string');
    expect(typeof result.string2).toBe('string');
    expect(result.string).toEqual('100');
    expect(result.string2).toEqual('100');
  });

  it('should recognize and convert to number', () => {
    expect(typeof result.number).toBe('number');
    expect(typeof result.number2).toBe('number');
    expect(result.number).toEqual(100);
    expect(result.number2).toEqual(100);
  });

  it('should recognize and convert to boolean', () => {
    expect(result.boolean).toBeTruthy();
    expect(result.boolean2).toBeFalsy();
  });
});

describe('implicit conversion follows the rules of @Type', () => {
  class Form {
    @Expose()
    readonly count: number;

    @Expose()
    readonly agreed: boolean;

    @Expose()
    readonly at: Date;
  }

  it('converts the values that hold a number, a boolean or a date-time', () => {
    const form = plainToInstance(
      Form,
      { count: '12', agreed: 'false', at: '2026-12-16T10:00:00Z' },
      { enableImplicitConversion: true },
    );

    expect(form).toEqual({ count: 12, agreed: false, at: new Date('2026-12-16T10:00:00Z') });
  });

  it('converts nothing in the transformations of an instance, whose values are those of the program', () => {
    class Item {
      @Expose()
      count: number;
    }
    const item = Object.assign(new Item(), { count: '3' });

    expect(instanceToPlain(item, { enableImplicitConversion: true })).toEqual({ count: '3' });
    expect(instanceToInstance(item, { enableImplicitConversion: true })).toEqual({ count: '3' });
  });

  it('leaves the other values as they are, for the validation to reject', () => {
    const form = plainToInstance(
      Form,
      { count: 'twelve', agreed: 'no', at: '2026-12-16' },
      { enableImplicitConversion: true },
    );

    expect(form).toEqual({ count: 'twelve', agreed: 'no', at: '2026-12-16' });
  });

  it('converts only primitives to a property declared as a string, and copies an object as it is', () => {
    class Comment {
      @Expose()
      readonly text: string;
    }
    const options = { enableImplicitConversion: true };

    for (const json of ['{"text":{"toString":null}}', '{"text":{}}']) {
      const text: unknown = plainToInstance(Comment, JSON.parse(json) as object, options).text;
      expect(text).toEqual((JSON.parse(json) as { text: object }).text);
      expect(Object.getPrototypeOf(text)).toBe(Object.prototype);
    }
    expect(plainToInstance(Comment, { text: new Date(0) }, options).text).toEqual(new Date(0));
    expect(plainToInstance(Comment, { text: NaN }, options).text).toBe(NaN);
    expect(plainToInstance(Comment, { text: 12n }, options).text).toBe('12');
  });

  it('converts an integer to a property declared as a bigint, and leaves the other values', () => {
    class Transfer {
      @Expose()
      readonly amount: bigint;

      @Type()
      readonly fee: bigint;
    }
    const options = { enableImplicitConversion: true };

    for (const [value, expected] of [
      ['9007199254740993123', 9007199254740993123n],
      [-12, -12n],
      [12n, 12n],
    ]) {
      const transfer = plainToInstance(Transfer, { amount: value, fee: value }, options);
      expect(transfer).toEqual({ amount: expected, fee: expected });
      expect(plainToInstance(Transfer, { fee: value }).fee).toBe(expected);
    }
    for (const value of ['', '1.5', '0x1f', true, {}, [{}], { id: 1 }]) {
      const plain = { amount: value, fee: value };
      expect(plainToInstance(Transfer, plain, options)).toEqual(plain);
    }
  });

  it('leaves every value of a property declared as a symbol as it is', () => {
    class Tag {
      @Expose()
      readonly kind: symbol;
    }

    for (const kind of ['12', 12, 12n, {}, [{}], { id: 1 }]) {
      expect(plainToInstance(Tag, { kind }, { enableImplicitConversion: true })).toEqual({ kind });
    }
  });

  it('finds the subclass that a value names for a property declared as a class with @Discriminator()', () => {
    @Discriminator({ property: 'type', subTypes: () => [{ name: 'dog', value: Dog }] })
    class Animal {}
    class Dog extends Animal {
      barks: boolean;
    }
    class Owner {
      @Expose()
      readonly pet: Animal;
    }
    const plain = { pet: { type: 'dog', barks: true } };

    const { pet } = plainToInstance(Owner, plain, { enableImplicitConversion: true });

    expect(pet).toStrictEqual(Object.assign(new Dog(), { barks: true }));
  });

  it('converts a string that makes a URL to a property declared as a URL, and leaves the other values', () => {
    class Bookmark {
      @Expose()
      readonly link: URL;
    }
    const options = { enableImplicitConversion: true };

    const bookmark = plainToInstance(Bookmark, { link: 'https://example.com/a' }, options);

    expect(bookmark.link).toBeInstanceOf(URL);
    expect(bookmark.link.href).toBe('https://example.com/a');
    expect(plainToInstance(Bookmark, { link: '/a' }, options).link).toBe('/a');
    expect(plainToInstance(Bookmark, { link: { href: '/a' } }, options).link).toEqual({ href: '/a' });
  });

  it('converts a date-time or a number to a property declared as a subclass of Date, and copies a date into it', async () => {
    class Moment extends Date {
      readonly time: number;

      constructor(time: number) {
        super(time);
        this.time = time;
      }
    }
    class Meeting {
      @Expose()
      readonly at: Moment;
    }
    const options = { enableImplicitConversion: true };
    const time = Date.UTC(2026, 11, 16, 10);

    for (const at of ['2026-12-16T10:00:00Z', time, new Date(time)]) {
      for (const meeting of [
        plainToInstance(Meeting, { at }, options),
        await plainToInstanceAsync(Meeting, { at }, options),
      ]) {
        expect(meeting.at).toBeInstanceOf(Moment);
        expect(meeting.at.time).toBe(time);
      }
    }
    expect(plainToInstance(Meeting, { at: '2026-12-16' }, options).at).toBe('2026-12-16');
    expect((await plainToInstanceAsync(Meeting, { at: '2026-12-16' }, options)).at).toBe('2026-12-16');
  });
});
