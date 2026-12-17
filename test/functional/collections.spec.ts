import 'reflect-metadata';
import { instanceToInstance, instanceToPlain, plainToInstance, Expose } from '../../src/index';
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

  it('instanceToInstance copies a Set and a subclass of Array into arrays, and a subclass of Map into a Map', () => {
    class Skills extends Array<string> {}
    class Registry extends Map<string, number> {}

    class Player {
      @Type(() => String, { collection: Set })
      skills: Set<string>;

      @Type(() => String, { collection: Skills })
      moves: Skills;

      @Type(() => Number, { collection: Map })
      scores: Registry;
    }

    const player = Object.assign(new Player(), {
      skills: new Set(['run']),
      moves: Skills.from(['jump']),
      scores: new Registry([['round', 1]]),
    });
    const copy = instanceToInstance(player);

    expect(copy.skills).toEqual(['run']);
    expect(Object.getPrototypeOf(copy.moves)).toBe(Array.prototype);
    expect(copy.moves).toEqual(['jump']);
    expect(Object.getPrototypeOf(copy.scores)).toBe(Map.prototype);
    expect([...copy.scores]).toEqual([['round', 1]]);
    expect(instanceToInstance(new Set([1, 2]))).toEqual([1, 2]);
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
