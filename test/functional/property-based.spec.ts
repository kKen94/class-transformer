import 'reflect-metadata';
import * as fc from 'fast-check';
import {
  Expose,
  instanceToInstance,
  instanceToInstanceAsync,
  instanceToPlain,
  instanceToPlainAsync,
  MaxDepthExceededError,
  plainToInstance,
  plainToInstanceAsync,
  snakeCaseNaming,
  Type,
} from '../../src/index';

// Each property below holds for every value that fast-check generates: it checks a hundred values per run, and on a
// failure it prints the smallest value it found and the seed that repeats the run.

/** The dates whose ISO string is a date-time of RFC 3339, with a year of four digits. */
const rfc3339Date = fc.date({
  min: new Date('0000-01-01T00:00:00.000Z'),
  max: new Date('9999-12-31T23:59:59.999Z'),
  noInvalidDate: true,
});

/** A finite number that JSON writes and reads back as it is: -0 becomes 0 in JSON. */
const jsonNumber = fc
  .double({ noNaN: true, noDefaultInfinity: true })
  .map(number => (Object.is(number, -0) ? 0 : number));

/** A key that a plain object keeps: `__proto__` would set its prototype. */
const plainKey = fc.string().filter(key => key !== '__proto__');

/** Writes a number of minutes as the offset of a date-time of RFC 3339, such as `+05:30` or `-03:00`. */
function formatOffset(minutes: number): string {
  const sign = minutes < 0 ? '-' : '+';
  const hours = String(Math.floor(Math.abs(minutes) / 60)).padStart(2, '0');
  return `${sign}${hours}:${String(Math.abs(minutes) % 60).padStart(2, '0')}`;
}

/** Runs a function, and gives what it returns or what it throws. */
function attempt(run: () => unknown): { value: unknown } | { error: unknown } {
  try {
    return { value: run() };
  } catch (error) {
    return { error };
  }
}

/** Freezes an object and every object it holds, so that a write to any of them throws. */
function deepFreeze(value: unknown): void {
  if (typeof value !== 'object' || value === null || Object.isFrozen(value)) return;
  Object.freeze(value);
  Object.values(value).forEach(deepFreeze);
}

describe('conversions of generated values', () => {
  it('converts every finite number written as a string back to the number', () => {
    fc.assert(
      fc.property(fc.double({ noNaN: true, noDefaultInfinity: true }), number => {
        // String(-0) is '0', which converts to 0: the two are equal, though not the same.
        expect(plainToInstance(Number, String(number)) === number).toBe(true);
        expect(plainToInstance(Number, number)).toBe(number);
      }),
    );
  });

  it('converts a string to a number only when Number() reads the same finite number from it', () => {
    fc.assert(
      fc.property(fc.string(), text => {
        const result = plainToInstance(Number, text);
        const isNumber = typeof result === 'number' && Number.isFinite(result) && result === Number(text);
        expect(result === text || isNumber).toBe(true);
      }),
    );
  });

  it('leaves numbers with blanks around them, and hexadecimal, binary and octal numbers, as they are', () => {
    const text = fc.oneof(
      fc.tuple(fc.constantFrom(' ', '\t', '\n'), jsonNumber).map(([blank, number]) => `${blank}${number}`),
      fc.tuple(jsonNumber, fc.constantFrom(' ', '\t', '\n')).map(([number, blank]) => `${number}${blank}`),
      fc.nat().map(number => `0x${number.toString(16)}`),
      fc.nat().map(number => `0b${number.toString(2)}`),
      fc.nat().map(number => `0o${number.toString(8)}`),
    );
    fc.assert(
      fc.property(text, value => {
        expect(plainToInstance(Number, value)).toBe(value);
      }),
    );
  });

  it('reads back every bigint from its text, and every safe integer, and makes a bigint of digits only', () => {
    fc.assert(
      fc.property(fc.bigInt(), fc.maxSafeInteger(), (bigint, integer) => {
        expect(plainToInstance(BigInt, instanceToPlain(bigint))).toBe(bigint);
        expect(plainToInstance(BigInt, integer)).toBe(BigInt(integer));
      }),
    );
    fc.assert(
      fc.property(fc.oneof(fc.string(), fc.string({ unit: fc.constantFrom(...'+-0123456789') })), text => {
        const result = plainToInstance(BigInt, text);
        const isInteger = /^[+-]?[0-9]+$/.test(text);
        expect(result).toBe(isInteger ? BigInt(text) : text);
      }),
    );
  });

  it('converts to a boolean only the eight values that hold one, and leaves any other value as it is', () => {
    const accepted = new Map<unknown, boolean>([
      [true, true],
      [1, true],
      ['true', true],
      ['1', true],
      [false, false],
      [0, false],
      ['false', false],
      ['0', false],
    ]);
    const value = fc.oneof(
      fc.constantFrom(...accepted.keys()),
      fc.string(),
      fc.double(),
      fc.bigInt(),
      fc.constantFrom(null, undefined),
    );
    fc.assert(
      fc.property(value, input => {
        expect(plainToInstance(Boolean, input)).toBe(accepted.has(input) ? accepted.get(input) : input);
      }),
      // Each of the eight values runs first, whatever else the run generates.
      { examples: [...accepted.keys()].map(input => [input] as [unknown]) },
    );
  });

  it('reads back every date from its ISO string, and from its time in milliseconds', () => {
    fc.assert(
      fc.property(rfc3339Date, date => {
        expect(plainToInstance(Date, date.toISOString())).toEqual(date);
        expect(plainToInstance(Date, date.getTime())).toEqual(date);
      }),
    );
  });

  it('reads the same instant from a date-time written with any offset', () => {
    // One day away from the first and the last date of four-digit years, so that the local time keeps four digits.
    const date = fc.date({
      min: new Date('0000-01-02T00:00:00.000Z'),
      max: new Date('9999-12-30T23:59:59.999Z'),
      noInvalidDate: true,
    });
    const offset = fc.integer({ min: -(23 * 60 + 59), max: 23 * 60 + 59 });
    fc.assert(
      fc.property(date, offset, (instant, minutes) => {
        const localTime = new Date(instant.getTime() + minutes * 60_000).toISOString().slice(0, -1);
        expect(plainToInstance(Date, `${localTime}${formatOffset(minutes)}`)).toEqual(instant);
      }),
    );
  });

  it('converts every string, finite number, bigint and boolean with String(), and no other primitive', () => {
    const convertible = fc.oneof(
      fc.string(),
      fc.double({ noNaN: true, noDefaultInfinity: true }),
      fc.bigInt(),
      fc.boolean(),
    );
    fc.assert(
      fc.property(convertible, input => {
        expect(plainToInstance(String, input)).toBe(String(input));
      }),
    );
    const other = fc.oneof(
      fc.constantFrom(NaN, Infinity, -Infinity),
      fc.string().map(description => Symbol(description)),
    );
    fc.assert(
      fc.property(other, input => {
        expect(plainToInstance(String, input)).toBe(input);
      }),
    );
  });
});

describe('round trips of generated values', () => {
  class Address {
    street!: string;
    city!: string;
  }

  class Photo {
    url!: string;

    @Type(() => Date)
    takenAt!: Date;
  }

  class Person {
    id!: number;
    name!: string;
    active!: boolean;
    tags!: string[];

    @Type(() => BigInt)
    followers!: bigint;

    @Type(() => Date)
    birthDate!: Date;

    @Type(() => Address)
    address!: Address;

    @Type(() => Photo)
    photos!: Photo[];

    @Type(() => Number, { collection: Map })
    scores!: Map<string, number>;

    @Type(() => Photo, { collection: Object })
    albums!: Record<string, Photo>;

    @Type(() => Photo, { collection: Set })
    favorites!: Set<Photo>;
  }

  const photo = fc.record({ url: fc.string(), takenAt: rfc3339Date }).map(fields => Object.assign(new Photo(), fields));

  const person = fc
    .record({
      id: fc.integer(),
      name: fc.string(),
      active: fc.boolean(),
      tags: fc.array(fc.string(), { maxLength: 3 }),
      followers: fc.bigInt(),
      birthDate: rfc3339Date,
      address: fc
        .record({ street: fc.string(), city: fc.string() })
        .map(fields => Object.assign(new Address(), fields)),
      photos: fc.array(photo, { maxLength: 3 }),
      scores: fc.array(fc.tuple(plainKey, jsonNumber), { maxLength: 3 }).map(entries => new Map(entries)),
      albums: fc.dictionary(plainKey, photo, { maxKeys: 3, noNullPrototype: true }),
      favorites: fc.array(photo, { maxLength: 3 }).map(photos => new Set(photos)),
    })
    .map(fields => Object.assign(new Person(), fields));

  /** The number of turns of the event loop that each value of a person comes after, in a promise; none for 0. */
  const turns = fc.array(fc.nat(6), { minLength: 40, maxLength: 60 });

  /** A copy of a value, with promises of some of its values and of theirs, that settle after some turns. */
  function withPromises(value: unknown, turnsOf: readonly number[]): unknown {
    let count = 0;
    const later = async (item: unknown, turnsLeft: number): Promise<unknown> => {
      for (let turn = 1; turn < turnsLeft; turn++) await Promise.resolve();
      return item;
    };
    const copy = (item: unknown): unknown => {
      const turnsLeft = turnsOf[count++ % turnsOf.length] ?? 0;
      const copied = copyOf(item);
      return turnsLeft === 0 ? copied : later(copied, turnsLeft);
    };
    const copyOf = (item: unknown): unknown => {
      if (Array.isArray(item)) return item.map(copy);
      if (item instanceof Set) return new Set([...(item as Set<unknown>)].map(copy));
      if (item instanceof Map)
        return new Map([...(item as Map<unknown, unknown>)].map(([key, held]) => [key, copy(held)]));
      if (typeof item !== 'object' || item === null || item instanceof Date) return item;
      const entries = Object.entries(item).map(([key, held]) => [key, copy(held)] as const);
      return Object.assign(Object.create(Object.getPrototypeOf(item) as object) as object, Object.fromEntries(entries));
    };
    return copy(value);
  }

  it('gives back an equal instance from the plain object that instanceToPlain makes', () => {
    fc.assert(
      fc.property(person, value => {
        expect(plainToInstance(Person, instanceToPlain(value))).toStrictEqual(value);
      }),
    );
  });

  it('gives back an equal instance from the JSON of that plain object', () => {
    fc.assert(
      fc.property(person, value => {
        const json = JSON.parse(JSON.stringify(instanceToPlain(value))) as object;
        expect(plainToInstance(Person, json)).toStrictEqual(value);
      }),
    );
  });

  it('copies an instance into an equal instance that shares no object with it', () => {
    fc.assert(
      fc.property(person, value => {
        const copy = instanceToInstance(value);
        expect(copy).toStrictEqual(value);
        expect(copy.address).not.toBe(value.address);
        expect(copy.birthDate).not.toBe(value.birthDate);
        expect(copy.scores).not.toBe(value.scores);
        expect(copy.albums).not.toBe(value.albums);
        expect(copy.favorites).not.toBe(value.favorites);
        copy.photos.forEach((copied, index) => expect(copied).not.toBe(value.photos[index]));
      }),
    );
  });

  it('never changes the values it is given', () => {
    fc.assert(
      fc.property(person, value => {
        const plain = instanceToPlain(value);
        const plainBefore = structuredClone(plain);
        const instanceBefore = instanceToInstance(value);
        deepFreeze(plain);
        deepFreeze(value);
        plainToInstance(Person, plain);
        instanceToPlain(value);
        instanceToInstance(value);
        expect(plain).toStrictEqual(plainBefore);
        expect(value).toStrictEqual(instanceBefore);
      }),
    );
  });

  it('gives the same results in async as in sync, whichever values are promises', async () => {
    await fc.assert(
      fc.asyncProperty(person, turns, async (value, turnsOf) => {
        const plain = instanceToPlain(value);
        const results: [unknown, unknown][] = [
          [await instanceToPlainAsync(withPromises(value, turnsOf)), plain],
          [await plainToInstanceAsync(Person, withPromises(plain, turnsOf) as object), plainToInstance(Person, plain)],
          [await instanceToInstanceAsync(withPromises(value, turnsOf)), instanceToInstance(value)],
        ];
        for (const [result, expected] of results) {
          expect(result).toStrictEqual(expected);
          expect(Object.keys(result as object)).toEqual(Object.keys(expected as object));
        }
      }),
    );
  });

  it('copies every key of a JSON object into an instance of a class without decorators, and back', () => {
    class Bag {}
    const json = fc
      .dictionary(
        fc.string().filter(key => !(key in Bag.prototype)),
        fc.jsonValue(),
      )
      // JSON.parse makes the objects that a client sends, with Object.prototype and own keys only.
      .map(object => JSON.parse(JSON.stringify(object)) as Record<string, unknown>)
      .filter(object => !JSON.stringify(object).includes('"__proto__"'));
    fc.assert(
      fc.property(json, object => {
        const bag = plainToInstance(Bag, object);
        expect(bag).toBeInstanceOf(Bag);
        expect(instanceToPlain(bag)).toStrictEqual(object);
      }),
    );
  });

  it('transforms a value as deep as maxDepth, and throws for a deeper one', () => {
    const limit = fc.integer({ min: 1, max: 80 });
    // The depth of the value, near the limit: a level or two less, as many, or a level or two more.
    const distance = fc.integer({ min: -2, max: 2 });
    fc.assert(
      fc.property(limit, distance, (maxDepth, offset) => {
        const levels = Math.max(1, maxDepth + offset);
        let value: object = {};
        for (let level = 1; level < levels; level++) value = { next: value };
        const outcome = attempt(() => instanceToPlain(value, { maxDepth }));
        expect(outcome).toStrictEqual(levels <= maxDepth ? { value } : { error: new MaxDepthExceededError(maxDepth) });
      }),
    );
  });
});

describe('naming policies with generated names', () => {
  /** A word of a name: a lowercase letter, then one to seven lowercase letters or digits. */
  const word = fc.stringMatching(/^[a-z][a-z0-9]{1,7}$/);
  const words = fc.array(word, { minLength: 1, maxLength: 4 });
  const capitalize = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

  it('gives back each camelCase name from the snake_case name that it writes', () => {
    fc.assert(
      fc.property(words, ([first = '', ...rest]) => {
        const name = first + rest.map(capitalize).join('');
        const plainName = snakeCaseNaming.toPlain(name);
        expect(plainName).toBe([first, ...rest].join('_'));
        expect(snakeCaseNaming.toClass?.(plainName)).toBe(name);
      }),
    );
  });

  class Account {
    userId!: number;
    displayName!: string;

    @Type(() => Date)
    createdAt!: Date;

    @Expose({ path: ['contact', 'email'] })
    contactEmail!: string;
  }

  const account = fc
    .record({ userId: fc.integer(), displayName: fc.string(), createdAt: rfc3339Date, contactEmail: fc.string() })
    .map(fields => Object.assign(new Account(), fields));

  it('gives back an equal instance from the plain object that a naming policy and paths shape', () => {
    const naming = { namingPolicy: snakeCaseNaming };
    fc.assert(
      fc.property(account, value => {
        const plain = instanceToPlain(value, naming);
        expect(Object.keys(plain).sort()).toEqual(['contact', 'created_at', 'display_name', 'user_id']);
        expect(plain.contact).toEqual({ email: value.contactEmail });
        expect(plainToInstance(Account, plain, naming)).toStrictEqual(value);
      }),
    );
  });
});
