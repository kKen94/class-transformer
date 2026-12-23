import {
  type AnyClass,
  type ClassTransformOptions,
  Exclude,
  Expose,
  instanceToInstance,
  instanceToInstanceAsync,
  plainToInstance,
  plainToInstanceAsync,
  Type,
} from '../../src/index';

// From the target ES2022 on, a class field without a value is a property of every instance, and holds undefined. With
// exposeUnsetFields: false, the instances that a transformation makes go without those that it did not set.

const unset = { exposeUnsetFields: false };

/** Makes an instance with the properties given, which its class declares without values. */
function make<T extends object>(cls: new () => T, properties: object = {}): T {
  return Object.assign(new cls(), properties);
}

/** Makes an instance of a class, or of the class of a value, from the value. */
type ToInstance = (cls: new () => object, value: object, options?: ClassTransformOptions) => unknown;

const all: [string, ToInstance][] = [
  ['plainToInstance', (cls, value, options) => plainToInstance(cls, value, options)],
  ['plainToInstanceAsync', (cls, value, options) => plainToInstanceAsync(cls, value, options)],
  ['instanceToInstance', (cls, value, options) => instanceToInstance(make(cls, value), options)],
  ['instanceToInstanceAsync', (cls, value, options) => instanceToInstanceAsync(make(cls, value), options)],
];

describe.each(all)('the class fields that hold undefined, in %s', (name, run) => {
  class Address {
    city: string;
    zip: string;
  }
  class User {
    name: string;
    nick: string;

    @Type(() => Address)
    address: Address;

    @Type(() => Address)
    others: Address[];
  }
  const value = { name: 'Ada', address: { city: 'Dushanbe' }, others: [{ zip: '734000' }] };

  // typestack/class-transformer#1216, #1689, #1830
  it('stay by default, and go with exposeUnsetFields: false, in the nested instances too', async () => {
    const kept = (await run(User, value)) as User;
    const left = (await run(User, value, unset)) as User;

    expect(Object.keys(kept)).toEqual(['name', 'nick', 'address', 'others']);
    expect(Object.keys(kept.address)).toEqual(['city', 'zip']);
    expect(left).toBeInstanceOf(User);
    expect(Object.keys(left)).toEqual(['name', 'address', 'others']);
    expect(left.address).toBeInstanceOf(Address);
    expect(Object.keys(left.address)).toEqual(['city']);
    expect(left.others.map(address => Object.keys(address))).toEqual([['zip']]);
  });

  it('stay when the option is given as undefined, which is its default', async () => {
    const user = (await run(User, value, { exposeUnsetFields: undefined })) as User;

    expect(Object.keys(user)).toContain('nick');
  });

  // typestack/class-transformer#1744
  it('stay when the class gives them a value, that of a property left out included', async () => {
    class Account {
      @Exclude()
      password = '';

      @Exclude()
      token: string;

      @Expose({ groups: ['admin'] })
      role = 'user';

      nick = null;
      name: string;
    }
    const account = (await run(Account, { password: 'x', token: 'x', role: 'admin', name: 'Ada' }, unset)) as Account;

    expect(account).toEqual({ password: '', role: 'user', nick: null, name: 'Ada' });
    expect(Object.keys(account)).toEqual(['password', 'role', 'nick', 'name']);
  });

  it('go once the promises of the object have resolved', async () => {
    class Post {
      title: unknown;
      text: unknown;
      draft: unknown;
      state: unknown = 'new';
    }
    const none = Promise.resolve(undefined);
    // The sync functions keep the promises, which are values.
    const isAsync = name.endsWith('Async');
    const post = (await run(Post, { title: Promise.resolve('a'), text: none, state: none }, unset)) as Post;

    expect(Object.keys(post)).toEqual(isAsync ? ['title', 'state'] : ['title', 'text', 'state']);
    expect(await post.title).toBe('a');
    // A value that the class gives stays when the promise resolves to undefined.
    expect(await post.state).toBe(isAsync ? 'new' : undefined);
  });

  it('stay in an instance that the constructor puts in a field, which the transformation did not make', async () => {
    class Settings {
      theme: string;
    }
    class Profile {
      @Exclude()
      settings = new Settings();

      name: string;
      nick: string;
    }
    const profile = (await run(Profile, { name: 'Ada' }, unset)) as Profile;

    expect(Object.keys(profile)).toEqual(['settings', 'name']);
    expect(Object.keys(profile.settings)).toEqual(['theme']);
  });

  it('stay, without an error, on an object that createInstance returns frozen', async () => {
    const createInstance = (cls: new () => object): object => Object.freeze(new cls());
    const user = await run(User, {}, { ...unset, createInstance });

    expect(user).toBeInstanceOf(User);
    expect(Object.keys(user as object)).toEqual(['name', 'nick', 'address', 'others']);
  });

  it('stay when they are accessors, as those that a library defines on an instance to observe its state', async () => {
    class Store {
      user: unknown;
      theme: unknown;

      constructor() {
        const state: Record<string, unknown> = {};
        const observed = {
          get: () => state.user,
          set: (user: unknown) => {
            state.user = user;
          },
        };
        Object.defineProperty(this, 'user', { ...observed, enumerable: true, configurable: true });
      }
    }
    const store = (await run(Store, {}, unset)) as Store;

    expect(Object.keys(store)).toEqual(['user']);
    store.user = 'Ada';
    expect(Object.getOwnPropertyDescriptor(store, 'user')?.get?.()).toBe('Ada');
  });

  it('stay in the values that the transformation keeps, in records and in the elements of arrays', async () => {
    class Kept {
      state: unknown;
    }
    class Holder {
      kept: unknown;
      list: unknown;

      @Type(() => Address, { collection: Object })
      record: Record<string, unknown>;
    }
    const kept = new Kept();
    const value = { kept, list: [undefined, 1], record: { none: undefined, home: { city: 'Dushanbe' } } };
    const holder = (await run(Holder, value, { ...unset, keepInstancesOf: [Kept] })) as Holder;

    expect(holder.kept).toBe(kept);
    expect(Object.keys(kept)).toEqual(['state']);
    expect(holder.list).toStrictEqual([undefined, 1]);
    expect(Object.keys(holder.record)).toEqual(['none', 'home']);
    expect(Object.keys(holder.record.home as object)).toEqual(['city']);
  });
});

describe('the class fields that hold undefined, with exposeDefaultValues', () => {
  it('go, and those with a default keep it', async () => {
    class Search {
      @Expose()
      size = 10;

      @Expose()
      text: string;
    }
    const options = { ...unset, exposeDefaultValues: true };

    for (const search of [plainToInstance(Search, {}, options), await plainToInstanceAsync(Search, {}, options)]) {
      expect(search.size).toBe(10);
      expect(Object.keys(search)).toEqual(['size']);
    }
  });
});

describe('the class fields that hold undefined, of the subclasses of built-in classes', () => {
  class Page extends Array<unknown> {
    total: number;
    limit = 10;
  }
  class Tags extends Set<unknown> {
    total: number;
    limit = 10;
  }
  class Ledger extends Map<unknown, unknown> {
    total: number;
    limit = 10;
  }
  class Moment extends Date {
    zone: string;
    limit = 10;
  }
  class Link extends URL {
    label: string;
    limit = 10;
  }
  const url = 'https://a.dev/';

  it.each([
    ['Array', make(Page, Page.from([1, undefined])), ['0', '1', 'limit']],
    ['Set', new Tags([undefined]), ['limit']],
    ['Map', new Ledger([['none', undefined]]), ['limit']],
    ['Date', new Moment(0), ['limit']],
    ['URL', new Link(url), ['limit']],
  ])('go from the copy of an instance of a subclass of %s', async (_name, value, keys) => {
    for (const copy of [instanceToInstance(value, unset), await instanceToInstanceAsync(value, unset)]) {
      expect(copy).not.toBe(value);
      expect(copy.constructor).toBe(value.constructor);
      expect(Object.keys(copy)).toEqual(keys);
    }
  });

  it('go from the copy of a collection once its elements have resolved, and never from its elements', async () => {
    const pages = make(Page, { total: undefined });
    pages.push(Promise.resolve(undefined), 2);

    const copy = await instanceToInstanceAsync(pages, unset);

    expect(copy).toHaveLength(2);
    expect(Object.keys(copy)).toEqual(['0', '1', 'limit']);
  });

  it('go from the instances that plainToInstance makes of plain values', async () => {
    class Holder {
      @Type(() => Object, { collection: Page })
      page: Page;

      @Type(() => Object, { collection: Tags })
      tags: Tags;

      @Type(() => Moment)
      moment: Moment;

      @Type(() => Moment)
      copied: Moment;

      @Type(() => Link)
      link: Link;
    }
    const plain = { page: [1], tags: [2], moment: '2026-12-16T10:00:00Z', copied: new Date(0), link: url };
    const later = { ...plain, page: [Promise.resolve(1)], tags: [Promise.resolve(2)] };

    for (const holder of [
      plainToInstance(Holder, plain, unset),
      await plainToInstanceAsync(Holder, plain, unset),
      await plainToInstanceAsync(Holder, later, unset),
    ]) {
      const { page, tags, moment, copied, link } = holder;
      expect([page, tags, moment, copied, link].map(value => value.constructor)).toEqual([
        Page,
        Tags,
        Moment,
        Moment,
        Link,
      ]);
      expect([...page, ...tags]).toEqual([1, 2]);
      expect(Object.keys(page)).toEqual(['0', 'limit']);
      expect([tags, moment, copied, link].map(value => Object.keys(value))).toEqual(Array(4).fill(['limit']));
    }
  });

  it.each<[AnyClass<object>, object]>([
    [Ledger, new Map([['none', undefined]])],
    [Ledger, { none: null }],
    [Tags, new Set([1])],
  ])('go from an instance of the class given to plainToInstance: %p of %p', async (cls, plain) => {
    for (const made of [plainToInstance(cls, plain, unset), await plainToInstanceAsync(cls, plain, unset)]) {
      expect(made).toBeInstanceOf(cls);
      expect(Object.keys(made)).toEqual(['limit']);
    }
  });
});
