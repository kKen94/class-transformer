import 'reflect-metadata';
import {
  Exclude,
  Expose,
  instanceToInstance,
  instanceToInstanceAsync,
  instanceToPlain,
  plainToInstance,
} from '../../src/index';
import { defaultMetadataStorage } from '../../src/metadata/default-metadata-storage';
import { Type } from '../../src/decorators';

describe('collections given with the collection option', () => {
  it('using Map', () => {
    defaultMetadataStorage.clear();

    class User {
      id: number;
      name: string;
      @Type(() => String, { collection: Map })
      weapons: Map<string, string>;
    }

    const plainUser = {
      id: 1,
      name: 'Max Pain',
      weapons: {
        firstWeapon: 'knife',
        secondWeapon: 'eagle',
        thirdWeapon: 'ak-47',
      },
    };

    const weapons = new Map<string, string>();
    weapons.set('firstWeapon', 'knife');
    weapons.set('secondWeapon', 'eagle');
    weapons.set('thirdWeapon', 'ak-47');

    const user = new User();
    user.id = 1;
    user.name = 'Max Pain';
    user.weapons = weapons;

    const classedUser = plainToInstance(User, plainUser);
    expect(classedUser).toBeInstanceOf(User);
    expect(classedUser.id).toEqual(1);
    expect(classedUser.name).toEqual('Max Pain');
    expect(classedUser.weapons).toBeInstanceOf(Map);
    expect(classedUser.weapons.size).toEqual(3);
    expect(classedUser.weapons.get('firstWeapon')).toEqual('knife');
    expect(classedUser.weapons.get('secondWeapon')).toEqual('eagle');
    expect(classedUser.weapons.get('thirdWeapon')).toEqual('ak-47');

    const plainedUser = instanceToPlain(user);
    expect(plainedUser).not.toBeInstanceOf(User);
    expect(plainedUser).toEqual({
      id: 1,
      name: 'Max Pain',
      weapons: {
        firstWeapon: 'knife',
        secondWeapon: 'eagle',
        thirdWeapon: 'ak-47',
      },
    });
  });

  it('using Set', () => {
    defaultMetadataStorage.clear();

    class User {
      id: number;
      name: string;
      @Type(() => String, { collection: Set })
      weapons: Set<string>;
    }

    const plainUser = {
      id: 1,
      name: 'Max Pain',
      weapons: ['knife', 'eagle', 'ak-47'],
    };

    const weapons = new Set<string>();
    weapons.add('knife');
    weapons.add('eagle');
    weapons.add('ak-47');

    const user = new User();
    user.id = 1;
    user.name = 'Max Pain';
    user.weapons = weapons;

    const classedUser = plainToInstance(User, plainUser);
    expect(classedUser).toBeInstanceOf(User);
    expect(classedUser.id).toEqual(1);
    expect(classedUser.name).toEqual('Max Pain');
    expect(classedUser.weapons).toBeInstanceOf(Set);
    expect(classedUser.weapons.size).toEqual(3);
    expect(classedUser.weapons.has('knife')).toBeTruthy();
    expect(classedUser.weapons.has('eagle')).toBeTruthy();
    expect(classedUser.weapons.has('ak-47')).toBeTruthy();

    const plainedUser = instanceToPlain(user);
    expect(plainedUser).not.toBeInstanceOf(User);
    expect(plainedUser).toEqual({
      id: 1,
      name: 'Max Pain',
      weapons: ['knife', 'eagle', 'ak-47'],
    });
  });

  it('fills a collection from a Set as from an array', () => {
    defaultMetadataStorage.clear();

    class Tags extends Set<string> {}

    class Weapon {
      model: string;
    }

    class User {
      @Type(() => Number, { collection: Set })
      scores: Set<number>;

      @Type(() => String, { collection: Tags })
      tags: Tags;

      @Type(() => Weapon, { collection: Set })
      weapons: Set<Weapon>;

      @Type(() => String)
      names: string[];
    }

    const user = plainToInstance(User, {
      scores: new Set(['1', 2]),
      tags: new Set(['new']),
      weapons: new Set([{ model: 'knife' }]),
      names: new Set(['Max']),
    });

    expect(user.scores).toBeInstanceOf(Set);
    expect([...user.scores]).toEqual([1, 2]);
    expect(Object.getPrototypeOf(user.tags)).toBe(Tags.prototype);
    expect([...user.tags]).toEqual(['new']);
    expect(user.weapons).toBeInstanceOf(Set);
    expect([...user.weapons]).toStrictEqual([Object.assign(new Weapon(), { model: 'knife' })]);
    expect(user.names).toEqual(['Max']);
  });

  it('using Map with objects', () => {
    defaultMetadataStorage.clear();

    class Weapon {
      model: string;
      range: number;

      constructor(model: string, range: number) {
        this.model = model;
        this.range = range;
      }
    }

    class User {
      id: number;
      name: string;
      @Type(() => Weapon, { collection: Map })
      weapons: Map<string, Weapon>;
    }

    const plainUser = {
      id: 1,
      name: 'Max Pain',
      weapons: {
        firstWeapon: {
          model: 'knife',
          range: 1,
        },
        secondWeapon: {
          model: 'eagle',
          range: 200,
        },
        thirdWeapon: {
          model: 'ak-47',
          range: 800,
        },
      },
    };

    const weapons = new Map<string, Weapon>();
    weapons.set('firstWeapon', new Weapon('knife', 1));
    weapons.set('secondWeapon', new Weapon('eagle', 200));
    weapons.set('thirdWeapon', new Weapon('ak-47', 800));

    const user = new User();
    user.id = 1;
    user.name = 'Max Pain';
    user.weapons = weapons;

    const classedUser = plainToInstance(User, plainUser);
    expect(classedUser).toBeInstanceOf(User);
    expect(classedUser.id).toEqual(1);
    expect(classedUser.name).toEqual('Max Pain');
    expect(classedUser.weapons).toBeInstanceOf(Map);
    expect(classedUser.weapons.size).toEqual(3);
    expect(classedUser.weapons.get('firstWeapon')).toBeInstanceOf(Weapon);
    expect(classedUser.weapons.get('firstWeapon')).toEqual({
      model: 'knife',
      range: 1,
    });
    expect(classedUser.weapons.get('secondWeapon')).toBeInstanceOf(Weapon);
    expect(classedUser.weapons.get('secondWeapon')).toEqual({
      model: 'eagle',
      range: 200,
    });
    expect(classedUser.weapons.get('thirdWeapon')).toBeInstanceOf(Weapon);
    expect(classedUser.weapons.get('thirdWeapon')).toEqual({
      model: 'ak-47',
      range: 800,
    });

    const plainedUser = instanceToPlain(user);
    expect(plainedUser).not.toBeInstanceOf(User);
    expect(plainedUser).toEqual({
      id: 1,
      name: 'Max Pain',
      weapons: {
        firstWeapon: {
          model: 'knife',
          range: 1,
        },
        secondWeapon: {
          model: 'eagle',
          range: 200,
        },
        thirdWeapon: {
          model: 'ak-47',
          range: 800,
        },
      },
    });
  });

  it('using Set with objects', () => {
    defaultMetadataStorage.clear();

    class Weapon {
      model: string;
      range: number;

      constructor(model: string, range: number) {
        this.model = model;
        this.range = range;
      }
    }

    class User {
      id: number;
      name: string;
      @Type(() => Weapon, { collection: Set })
      weapons: Set<Weapon>;
    }

    const plainUser = {
      id: 1,
      name: 'Max Pain',
      weapons: [
        { model: 'knife', range: 1 },
        { model: 'eagle', range: 200 },
        { model: 'ak-47', range: 800 },
      ],
    };

    const weapons = new Set<Weapon>();
    weapons.add(new Weapon('knife', 1));
    weapons.add(new Weapon('eagle', 200));
    weapons.add(new Weapon('ak-47', 800));

    const user = new User();
    user.id = 1;
    user.name = 'Max Pain';
    user.weapons = weapons;

    const classedUser = plainToInstance(User, plainUser);
    expect(classedUser).toBeInstanceOf(User);
    expect(classedUser.id).toEqual(1);
    expect(classedUser.name).toEqual('Max Pain');
    expect(classedUser.weapons).toBeInstanceOf(Set);
    expect(classedUser.weapons.size).toEqual(3);
    const it = classedUser.weapons.values();
    const first = it.next().value;
    const second = it.next().value;
    const third = it.next().value;
    expect(first).toBeInstanceOf(Weapon);
    expect(first).toEqual({ model: 'knife', range: 1 });
    expect(second).toBeInstanceOf(Weapon);
    expect(second).toEqual({ model: 'eagle', range: 200 });
    expect(third).toBeInstanceOf(Weapon);
    expect(third).toEqual({ model: 'ak-47', range: 800 });

    const plainedUser = instanceToPlain(user);
    expect(plainedUser).not.toBeInstanceOf(User);
    expect(plainedUser).toEqual({
      id: 1,
      name: 'Max Pain',
      weapons: [
        { model: 'knife', range: 1 },
        { model: 'eagle', range: 200 },
        { model: 'ak-47', range: 800 },
      ],
    });
  });

  it('using Map with objects with Expose', () => {
    defaultMetadataStorage.clear();

    class Weapon {
      @Expose()
      model: string;

      @Expose()
      range: number;

      constructor(model: string, range: number) {
        this.model = model;
        this.range = range;
      }
    }

    class User {
      @Expose() id: number;
      @Expose() name: string;
      @Expose()
      @Type(() => Weapon, { collection: Map })
      weapons: Map<string, Weapon>;
    }

    const plainUser = {
      id: 1,
      name: 'Max Pain',
      weapons: {
        firstWeapon: {
          model: 'knife',
          range: 1,
        },
        secondWeapon: {
          model: 'eagle',
          range: 200,
        },
        thirdWeapon: {
          model: 'ak-47',
          range: 800,
        },
      },
    };

    const weapons = new Map<string, Weapon>();
    weapons.set('firstWeapon', new Weapon('knife', 1));
    weapons.set('secondWeapon', new Weapon('eagle', 200));
    weapons.set('thirdWeapon', new Weapon('ak-47', 800));

    const user = new User();
    user.id = 1;
    user.name = 'Max Pain';
    user.weapons = weapons;
    const plainedUser = instanceToPlain(user);
    expect(plainedUser).not.toBeInstanceOf(User);
    expect(plainedUser).toEqual({
      id: 1,
      name: 'Max Pain',
      weapons: {
        firstWeapon: {
          model: 'knife',
          range: 1,
        },
        secondWeapon: {
          model: 'eagle',
          range: 200,
        },
        thirdWeapon: {
          model: 'ak-47',
          range: 800,
        },
      },
    });

    function checkPlainToClassUser(classUser: User) {
      expect(classUser).toBeInstanceOf(User);
      expect(classUser.id).toEqual(1);
      expect(classUser.name).toEqual('Max Pain');
      expect(classUser.weapons).toBeInstanceOf(Map);
      expect(classUser.weapons.size).toEqual(3);
      expect(classUser.weapons.get('firstWeapon')).toBeInstanceOf(Weapon);
      expect(classUser.weapons.get('firstWeapon')).toEqual({
        model: 'knife',
        range: 1,
      });
      expect(classUser.weapons.get('secondWeapon')).toBeInstanceOf(Weapon);
      expect(classUser.weapons.get('secondWeapon')).toEqual({
        model: 'eagle',
        range: 200,
      });
      expect(classUser.weapons.get('thirdWeapon')).toBeInstanceOf(Weapon);
      expect(classUser.weapons.get('thirdWeapon')).toEqual({
        model: 'ak-47',
        range: 800,
      });
    }

    const classedUser = plainToInstance(User, plainUser, { excludeExtraneousValues: false });
    checkPlainToClassUser(classedUser);

    const classedUser2 = plainToInstance(User, plainUser, { excludeExtraneousValues: true });
    checkPlainToClassUser(classedUser2);
  });

  it('keeps the keys of a Map that are also names of its members, such as size and get', () => {
    defaultMetadataStorage.clear();

    class Item {
      @Type(() => String, { collection: Map })
      labels: Map<string, string>;
    }

    const plainItem = { labels: { size: 'large', get: 'soon', color: 'red' } };
    const entries = [
      ['size', 'large'],
      ['get', 'soon'],
      ['color', 'red'],
    ];

    const item = plainToInstance(Item, plainItem);
    expect([...item.labels]).toEqual(entries);
    expect([...instanceToInstance(item).labels]).toEqual(entries);
    expect(instanceToPlain(item)).toEqual(plainItem);
  });

  it('instanceToInstance keeps the class of an array, a Set, a Map and their subclasses', () => {
    class Skills extends Array<string> {}
    class Tags extends Set<string> {}
    class Registry extends Map<string, number> {}
    class Photo {
      id: number;

      @Exclude()
      secret: string;
    }

    class Player {
      @Type(() => String, { collection: Set })
      skills: Set<string>;

      @Type(() => String, { collection: Skills })
      moves: Skills;

      @Type(() => Number, { collection: Map })
      scores: Registry;

      tags: Tags;

      photos: Set<Photo>;
    }

    const player = Object.assign(new Player(), {
      skills: new Set(['run']),
      moves: Skills.from(['jump']),
      scores: new Registry([['round', 1]]),
      tags: new Tags(['new']),
      photos: new Set([Object.assign(new Photo(), { id: 1, secret: 'hidden' })]),
    });
    const copy = instanceToInstance(player);

    expect(copy.skills).toBeInstanceOf(Set);
    expect(copy.skills).not.toBe(player.skills);
    expect([...copy.skills]).toEqual(['run']);
    expect(Object.getPrototypeOf(copy.moves)).toBe(Skills.prototype);
    expect([...copy.moves]).toEqual(['jump']);
    expect(Object.getPrototypeOf(copy.scores)).toBe(Registry.prototype);
    expect([...copy.scores]).toEqual([['round', 1]]);
    expect(Object.getPrototypeOf(copy.tags)).toBe(Tags.prototype);
    expect([...copy.tags]).toEqual(['new']);
    // The elements are transformed as before: an instance keeps its class, and its decorators apply.
    const [photo] = [...copy.photos];
    expect(photo).toBeInstanceOf(Photo);
    expect(photo?.id).toBe(1);
    expect(photo?.secret).toBeUndefined();
    expect(photo).not.toBe([...player.photos][0]);
  });

  it('instanceToInstance copies the elements or entries of a subclass, then its other own properties', () => {
    class Lines extends Array<string> {
      label = 'default';
    }
    class Registry extends Map<string, number> {
      owner = 'nobody';
    }
    const lines = Object.assign(Lines.from(['a']), { label: 'custom' });
    const registry = Object.assign(new Registry([['round', 1]]), { owner: 'ada' });

    const copies = instanceToInstance([lines, registry]);

    expect(copies[0]).toBeInstanceOf(Lines);
    expect([...(copies[0] as Lines)]).toEqual(['a']);
    expect((copies[0] as Lines).label).toBe('custom');
    expect(copies[1]).toBeInstanceOf(Registry);
    expect([...(copies[1] as Registry)]).toEqual([['round', 1]]);
    expect((copies[1] as Registry).owner).toBe('ada');
  });

  describe('a subclass whose constructor adds elements or entries', () => {
    class Lines extends Array<string> {
      constructor() {
        super();
        this.push('header');
      }
    }
    class Tags extends Set<string> {
      constructor() {
        super(['default']);
      }
    }
    class Ledger extends Map<string, unknown> {
      constructor() {
        super([['opening', 0]]);
      }
    }

    it('holds only the copies of the elements and entries, in instanceToInstance', () => {
      const lines = Object.assign(new Lines(), ['a', 'b']);
      const tags = new Tags();
      tags.delete('default');
      tags.add('paid');
      const ledger = new Ledger();
      ledger.delete('opening');
      ledger.set('vat', 2);

      const [linesCopy, tagsCopy, ledgerCopy] = instanceToInstance([lines, tags, ledger]);

      expect(linesCopy).toBeInstanceOf(Lines);
      expect([...linesCopy]).toEqual(['a', 'b']);
      expect(tagsCopy).toBeInstanceOf(Tags);
      expect([...tagsCopy]).toEqual(['paid']);
      expect(ledgerCopy).toBeInstanceOf(Ledger);
      expect([...ledgerCopy]).toEqual([['vat', 2]]);
    });

    it('holds only the transformed elements and entries of the plain value, in plainToInstance', () => {
      class Account {
        @Type(() => String, { collection: Lines })
        lines: Lines;

        @Type(() => String, { collection: Tags })
        tags: Tags;

        @Type(() => Ledger)
        ledger: Ledger;
      }

      const account = plainToInstance(Account, { lines: ['a', 'b'], tags: ['paid'], ledger: { vat: 2 } });

      expect(account.lines).toBeInstanceOf(Lines);
      expect([...account.lines]).toEqual(['a', 'b']);
      for (const tags of [account.tags, plainToInstance(Tags, new Set(['paid']))]) {
        expect(tags).toBeInstanceOf(Tags);
        expect([...tags]).toEqual(['paid']);
      }
      for (const ledger of [
        account.ledger,
        plainToInstance(Ledger, new Map([['vat', 2]])),
        plainToInstance(Ledger, { vat: 2 }),
      ]) {
        expect(ledger).toBeInstanceOf(Ledger);
        expect([...ledger]).toEqual([['vat', 2]]);
      }
    });
  });

  it('instanceToInstance keeps the class of a collection given to it, also in an array and once it resolves', async () => {
    class Skills extends Array<string> {}
    class Tags extends Set<string> {}

    const set = instanceToInstance(new Set([1, 2]));
    const skills = instanceToInstance(Skills.from(['jump']));
    const [inner] = instanceToInstance([new Set(['a'])]);
    const tags = await instanceToInstanceAsync(new Tags([Promise.resolve('new') as unknown as string]));

    expect(set).toEqual(new Set([1, 2]));
    expect(Object.getPrototypeOf(skills)).toBe(Skills.prototype);
    expect([...skills]).toEqual(['jump']);
    expect(inner).toEqual(new Set(['a']));
    expect(Object.getPrototypeOf(tags)).toBe(Tags.prototype);
    expect([...tags]).toEqual(['new']);
  });

  it('plainToInstance with Set, or a subclass of it, transforms the elements of a Set into a new Set of that class', () => {
    class Tags extends Set<unknown> {}
    class Photo {
      id: number;

      @Exclude()
      secret: string;
    }
    const plain = { b: 1 };
    const photo = Object.assign(new Photo(), { id: 7, secret: 'hidden' });

    for (const cls of [Set, Tags] as (new (values?: unknown[]) => Set<unknown>)[]) {
      const result = plainToInstance(cls, new Set<unknown>(['a', 1, plain, photo]));
      const [a, one, object, instance] = [...result] as [string, number, object, Photo];

      expect(Object.getPrototypeOf(result)).toBe(cls.prototype);
      expect([a, one, object]).toEqual(['a', 1, plain]);
      expect(object).not.toBe(plain);
      expect(instance).toBeInstanceOf(Photo);
      expect(instance.id).toBe(7);
      expect(instance.secret).toBeUndefined();
      expect(plainToInstance(cls, [new Set([1])])).toEqual([new cls([1])]);
    }
  });

  it('plainToInstance makes the outer collection of nested ones only with the collection option', () => {
    class Photo {
      id: number;
    }
    class Album {
      @Type(() => Photo, { collection: Set })
      groups: Set<Photo[]>;

      @Type(() => Photo, { collection: Map })
      byName: Map<string, Photo | Photo[]>;
    }
    const photo = Object.assign(new Photo(), { id: 1 });

    const album = plainToInstance(Album, { groups: [[{ id: 1 }], []], byName: { a: { id: 1 }, b: [{ id: 1 }] } });

    expect(album.groups).toStrictEqual(new Set([[photo], []]));
    expect(album.byName).toStrictEqual(
      new Map<string, unknown>([
        ['a', photo],
        ['b', [photo]],
      ]),
    );
  });

  it('instanceToPlain still makes arrays of every collection, and a plain object of a Map', () => {
    class Tags extends Set<string> {}
    class Registry extends Map<string, number> {}

    expect(instanceToPlain({ tags: new Tags(['new']), scores: new Registry([['round', 1]]) })).toStrictEqual({
      tags: ['new'],
      scores: { round: 1 },
    });
  });

  it('writes the keys of a Map as the keys that the [] operator gives, transforming to a plain object', () => {
    const symbol = Symbol('key');
    const map = new Map<unknown, string>([
      [1, 'number'],
      [true, 'boolean'],
      [symbol, 'symbol'],
      [{ id: 1 }, 'object'],
    ]);

    expect(instanceToPlain({ map }).map).toEqual({
      '1': 'number',
      true: 'boolean',
      [symbol]: 'symbol',
      '[object Object]': 'object',
    });
  });
});
