import {
  Exclude,
  Expose,
  instanceToInstance,
  instanceToPlain,
  type NamingPolicy,
  plainToInstance,
  snakeCaseNaming,
  Transform,
  type TransformFnParams,
  Type,
} from '../../src/index';

// The options that limit @Expose, @Exclude and @Transform to a direction, to groups or to versions, on properties and
// on classes, and which decorator counts when several of them name one property.

describe('several @Expose on one property', () => {
  // typestack/class-transformer#378, #1192
  it('give it a name for each direction', () => {
    class User {
      @Expose({ name: 'user_name', toClassOnly: true })
      @Expose({ name: 'userName', toPlainOnly: true })
      name: string;
    }
    class Reversed {
      @Expose({ name: 'userName', toPlainOnly: true })
      @Expose({ name: 'user_name', toClassOnly: true })
      name: string;
    }

    for (const cls of [User, Reversed]) {
      const user = plainToInstance(cls, { user_name: 'Ada' });

      expect(user).toEqual({ name: 'Ada' });
      expect(instanceToPlain(user)).toEqual({ userName: 'Ada' });
      expect(instanceToInstance(user)).toEqual({ name: 'Ada' });
      expect(plainToInstance(cls, { userName: 'Ada' }).name).toBeUndefined();
    }
  });

  it('give it the name of the top one that applies: the most special one goes on top', () => {
    class User {
      @Expose({ name: 'full', groups: ['admin'] })
      @Expose({ name: 'short' })
      name: string;
    }
    class ShortOnTop {
      @Expose({ name: 'short' })
      @Expose({ name: 'full', groups: ['admin'] })
      name: string;
    }
    const plain = { full: 'Ada Lovelace', short: 'Ada' };

    expect(plainToInstance(User, plain)).toEqual({ name: 'Ada' });
    expect(plainToInstance(User, plain, { groups: ['admin'] })).toEqual({ name: 'Ada Lovelace' });
    expect(instanceToPlain(Object.assign(new User(), { name: 'x' }))).toEqual({ short: 'x' });
    expect(instanceToPlain(Object.assign(new User(), { name: 'x' }), { groups: ['admin'] })).toEqual({ full: 'x' });

    expect(plainToInstance(ShortOnTop, plain, { groups: ['admin'] })).toEqual({ name: 'Ada' });
    expect(instanceToPlain(Object.assign(new ShortOnTop(), { name: 'x' }), { groups: ['admin'] })).toEqual({
      short: 'x',
    });
  });

  it('give it the name of the top one when the transformation has the groups of both, and none without a group', () => {
    class User {
      @Expose({ name: 'for_admins', groups: ['admin'] })
      @Expose({ name: 'for_owners', groups: ['owner'] })
      name: string;
    }
    const plain = { for_admins: 'a', for_owners: 'o' };
    const user = Object.assign(new User(), { name: 'x' });

    expect(plainToInstance(User, plain, { groups: ['owner', 'admin'] })).toEqual({ name: 'a' });
    expect(plainToInstance(User, plain, { groups: ['owner'] })).toEqual({ name: 'o' });
    expect(plainToInstance(User, plain)).toEqual({});
    expect(instanceToPlain(user, { groups: ['owner', 'admin'] })).toEqual({ for_admins: 'x' });
    expect(instanceToPlain(user, { groups: ['guest'] })).toEqual({});
    expect(instanceToPlain(user)).toEqual({});
  });

  // typestack/class-transformer#121
  it('give it a name for each version, and without a version the name of the top one', () => {
    class Photo {
      @Expose({ name: 'old', until: 2 })
      @Expose({ name: 'new', since: 2 })
      title: string;
    }
    const plain = { old: 'o', new: 'n' };
    const photo = Object.assign(new Photo(), { title: 'x' });

    expect(plainToInstance(Photo, plain, { version: 1 })).toEqual({ title: 'o' });
    expect(plainToInstance(Photo, plain, { version: 2 })).toEqual({ title: 'n' });
    expect(plainToInstance(Photo, plain)).toEqual({ title: 'o' });
    expect(instanceToPlain(photo, { version: 1 })).toEqual({ old: 'x' });
    expect(instanceToPlain(photo, { version: 2 })).toEqual({ new: 'x' });
    expect(instanceToPlain(photo)).toEqual({ old: 'x' });
  });

  it('may give it a path in one direction and a name in the other', () => {
    class User {
      @Expose({ path: ['address', 'city'], toClassOnly: true })
      @Expose({ name: 'town', toPlainOnly: true })
      city: string;
    }

    const user = plainToInstance(User, { address: { city: 'Dushanbe' } });

    expect(user).toEqual({ city: 'Dushanbe' });
    expect(instanceToPlain(user)).toEqual({ town: 'Dushanbe' });
  });

  it('replace those of the parent for the same direction only, all together', () => {
    class Person {
      @Expose({ name: 'in_admin', groups: ['admin'], toClassOnly: true })
      @Expose({ name: 'in', toClassOnly: true })
      @Expose({ name: 'out', toPlainOnly: true })
      name: string;

      @Expose({ path: ['address', 'city'], toClassOnly: true })
      city: string;
    }
    class User extends Person {
      @Expose({ name: 'user_out', toPlainOnly: true })
      override name = '';

      @Expose({ name: 'town', toPlainOnly: true })
      override city = '';
    }
    class Admin extends Person {
      @Expose({ name: 'admin_in', toClassOnly: true })
      override name = '';
    }
    const plain = { in_admin: 'x', in: 'y', admin_in: 'z', address: { city: 'Dushanbe' } };

    const user = plainToInstance(User, plain);
    expect(user).toMatchObject({ name: 'y', city: 'Dushanbe' });
    expect(plainToInstance(User, plain, { groups: ['admin'] }).name).toBe('x');
    expect(instanceToPlain(user)).toMatchObject({ user_out: 'y', town: 'Dushanbe' });

    expect(plainToInstance(Admin, plain, { groups: ['admin'] }).name).toBe('z');
    expect(instanceToPlain(plainToInstance(Admin, plain))).toMatchObject({ out: 'z' });
  });

  it('give it a name that comes before the one of the naming policy, in each direction by itself', () => {
    class User {
      @Expose({ name: 'login', toClassOnly: true })
      userName = '';

      @Expose({ name: 'mail', toPlainOnly: true })
      mainEmail = '';
    }
    const options = { namingPolicy: snakeCaseNaming };

    const user = plainToInstance(User, { login: 'ada', main_email: 'ada@example.com' }, options);

    expect(user).toEqual({ userName: 'ada', mainEmail: 'ada@example.com' });
    expect(instanceToPlain(user, options)).toEqual({ user_name: 'ada', mail: 'ada@example.com' });
  });

  // typestack/class-transformer#1259
  it('expose it in the directions of those that apply, under excludeAll and excludeExtraneousValues', () => {
    @Exclude()
    class User {
      @Expose({ name: 'in', toClassOnly: true })
      @Expose({ name: 'in_admin', groups: ['admin'], toClassOnly: true })
      written: string;

      @Expose({ name: 'out', toPlainOnly: true })
      read: string;
    }
    class Account {
      @Expose({ name: 'in', toClassOnly: true })
      written: string;

      @Expose({ name: 'out', toPlainOnly: true })
      read: string;
    }
    const plain = { in: 'i', out: 'o', written: 'w', read: 'r' };

    for (const [cls, options] of [
      [User, {}],
      [Account, { strategy: 'excludeAll' }],
      [Account, { excludeExtraneousValues: true }],
    ] as const) {
      expect(plainToInstance<User | Account, object>(cls, plain, options)).toEqual({ written: 'i' });
      expect(instanceToPlain(Object.assign(new cls(), { written: 'w', read: 'r' }), options)).toEqual({ out: 'r' });
    }
  });

  it('leave an older name to a @Transform function that reads it', () => {
    class User {
      @Expose()
      @Transform(({ value, obj }) => value ?? obj.old_name, { toClassOnly: true })
      name: string;
    }

    expect(plainToInstance(User, { name: 'Ada' }).name).toBe('Ada');
    expect(plainToInstance(User, { old_name: 'Ada' }).name).toBe('Ada');
    expect(plainToInstance(User, { name: 'Ada', old_name: 'Augusta' }).name).toBe('Ada');
    // The older key itself is one that the class does not know.
    expect(plainToInstance(User, { old_name: 'Ada' })).toEqual({ name: 'Ada', old_name: 'Ada' });
    expect(plainToInstance(User, { old_name: 'Ada' }, { excludeExtraneousValues: true })).toEqual({ name: 'Ada' });
  });
});

// A name that the class gives to a property and the transformation does not use is no unknown key: copied, it would put
// on the instance what its group, its version or @Exclude leaves out.
describe('the names of the @Expose that are not used', () => {
  class Account {
    @Expose({ name: 'is_admin', groups: ['admin'] })
    isAdmin: boolean;

    @Expose({ name: 'new_plan', since: 2 })
    @Expose({ name: 'old_plan', until: 2 })
    plan: string;

    @Expose({ path: ['internal', 'note'], groups: ['admin'] })
    note: string;

    @Expose({ name: 'secret_code' })
    @Exclude({ toClassOnly: true })
    code: string;

    @Expose({ name: 'written_only', toPlainOnly: true })
    written: string;
  }
  const plain = {
    is_admin: true,
    old_plan: 'old',
    new_plan: 'new',
    internal: { note: 'note' },
    secret_code: 'code',
    unknown: 'kept',
  };
  const ownFields = Object.keys(new Account());

  it('fill nothing in plainToInstance: the instance gets no property of that name', () => {
    expect(Object.keys(plainToInstance(Account, { is_admin: true }))).toEqual(ownFields);
    expect(Object.keys(plainToInstance(Account, plain))).toEqual([...ownFields, 'unknown']);

    expect(plainToInstance(Account, plain)).toEqual({ plan: 'new', unknown: 'kept' });
    expect(plainToInstance(Account, plain, { version: 1 })).toEqual({ plan: 'old', unknown: 'kept' });
    expect(plainToInstance(Account, plain, { version: 1, groups: ['admin'] })).toEqual({
      isAdmin: true,
      plan: 'old',
      unknown: 'kept',
      note: 'note',
    });
  });

  it('are those of the direction of the transformation: a name of the other one is an unknown key', () => {
    expect(plainToInstance(Account, { written_only: 'kept' })).toEqual({ written_only: 'kept' });
  });

  it('fill nothing with a naming policy, which gives the excluded properties names too', () => {
    class User {
      @Exclude()
      passwordHash: string;

      @Expose({ name: 'is_admin', groups: ['admin'] })
      superUser: boolean;

      @Expose({ groups: ['admin'] })
      salaryBand: string;

      @Expose({ name: 'nick', groups: ['admin'] })
      @Expose({ groups: ['friend'] })
      nickName: string;
    }
    const sent = {
      password_hash: 1,
      passwordHash: 1,
      is_admin: 1,
      super_user: 1,
      superUser: 1,
      salary_band: 1,
      salaryBand: 1,
    };
    const names = { nick: 'n', nick_name: 'nn', nickName: 'nN' };
    // Without toClass, the policy keeps the keys that it does not know as they are.
    const policies: NamingPolicy[] = [snakeCaseNaming, { toPlain: name => snakeCaseNaming.toPlain(name) }];

    for (const namingPolicy of policies) {
      const user = plainToInstance(User, { ...sent, ...names }, { namingPolicy });
      expect(Object.keys(user)).toEqual(Object.keys(new User()));
      expect(user).toEqual({});
      expect(plainToInstance(User, { ...sent, ...names }, { namingPolicy, groups: ['friend'] })).toEqual({
        nickName: 'nn',
      });
      expect(plainToInstance(User, names, { namingPolicy, groups: ['admin'] })).toEqual({ nickName: 'n' });
    }
  });

  it('fill nothing when toClass of a naming policy gives them for another key', () => {
    class Payment {
      @Expose({ name: 'cardNumber', groups: ['billing'] })
      card: string;
    }
    const payment = plainToInstance(Payment, { card_number: '4242', other_key: 1 }, { namingPolicy: snakeCaseNaming });

    expect(payment).toEqual({ otherKey: 1 });
  });

  it('fill the property that a child class has under a name that its parent gave to another one', () => {
    class Post {
      @Expose({ name: 'title' })
      heading: string;
    }
    class DecoratedArticle extends Post {
      @Expose({ name: 'heading_text' })
      override heading = '';

      @Expose()
      title: string;
    }
    class InitializedArticle extends Post {
      @Expose({ name: 'heading_text' })
      override heading = '';

      title = '';
    }
    class Note extends Post {
      @Expose({ name: 'heading_text' })
      override heading = '';
    }
    // A property that new instances lack, which its decorator alone names.
    class TypedNote extends Note {}
    Type(() => Number)(TypedNote.prototype, 'title');
    const plain = { heading_text: 'h', title: '1' };

    expect(plainToInstance(DecoratedArticle, plain)).toEqual({ heading: 'h', title: '1' });
    expect(plainToInstance(InitializedArticle, plain)).toEqual({ heading: 'h', title: '1' });
    expect(plainToInstance(TypedNote, plain)).toEqual({ heading: 'h', title: 1 });
    // Without a property of that name, the key is the name of the parent.
    expect(plainToInstance(Note, plain)).toEqual({ heading: 'h' });
  });
});

describe('several properties exposed under one name', () => {
  // typestack/class-transformer#1503
  it('all take its value from the plain object, each through its own functions', () => {
    class Place {
      @Expose({ name: 'location' })
      @Transform(({ value }) => (value as number[])[0], { toClassOnly: true })
      latitude: number;

      @Expose({ name: 'location' })
      @Transform(({ value }) => (value as number[])[1], { toClassOnly: true })
      longitude: number;
    }

    expect(plainToInstance(Place, { location: [45, 9] })).toEqual({ latitude: 45, longitude: 9 });
    expect(plainToInstance(Place, { location: [45, 9] }, { excludeExtraneousValues: true })).toEqual({
      latitude: 45,
      longitude: 9,
    });
  });

  it('take it in the order of their @Expose, each with its own type, and share no object', () => {
    const order: string[] = [];
    const note =
      (name: string) =>
      ({ value }: TransformFnParams): unknown => {
        order.push(name);
        return value;
      };
    class Person {
      name: string;
    }
    class Author {
      name: string;
    }
    class Post {
      @Expose({ name: 'user' })
      @Type(() => Person)
      @Transform(note('person'))
      person: Person;

      @Expose({ name: 'user' })
      @Type(() => Author)
      @Transform(note('author'))
      author: Author;

      @Expose({ name: 'user' })
      @Type(() => Author)
      @Transform(note('copy'))
      copy: Author;
    }

    const post = plainToInstance(Post, { user: { name: 'Ada' } });

    expect(post.person).toBeInstanceOf(Person);
    expect(post.author).toBeInstanceOf(Author);
    expect(post.copy).toEqual(post.author);
    expect(post.copy).not.toBe(post.author);
    expect(order).toEqual(['person', 'author', 'copy']);
  });

  it('may come from different classes of the hierarchy', () => {
    class Item {
      @Expose({ name: 'id' })
      itemId: string;
    }
    class Product extends Item {
      @Expose({ name: 'id' })
      productId: string;
    }

    expect(plainToInstance(Product, { id: '7' })).toEqual({ itemId: '7', productId: '7' });
  });

  it('leave out a property without @Expose of that name', () => {
    class Item {
      @Expose({ name: 'id' })
      itemId: string;

      id = 'the default';
    }

    expect(plainToInstance(Item, { id: '7' })).toEqual({ id: 'the default', itemId: '7' });
  });

  it('are accepted with a naming policy when an @Expose gives the name to each, and refused when the policy does', () => {
    const options = { namingPolicy: snakeCaseNaming };
    class Place {
      @Expose({ name: 'geo_point' })
      latitude: string;

      @Expose({ name: 'geo_point' })
      longitude: string;
    }
    class Clash {
      @Expose({ name: 'geo_point' })
      latitude = '';

      geoPoint = '';
    }

    expect(plainToInstance(Place, { geo_point: 'x' }, options)).toEqual({ latitude: 'x', longitude: 'x' });
    expect(instanceToPlain(Object.assign(new Place(), { latitude: 'a', longitude: 'b' }), options)).toEqual({
      geo_point: 'b',
    });
    const clash =
      'The properties latitude and geoPoint of Clash take one place in plain objects, geo_point: give one of them ' +
      'another name or path with @Expose.';
    expect(() => plainToInstance(Clash, {}, options)).toThrow(new TypeError(clash));
    expect(() => instanceToPlain(new Clash(), options)).toThrow(new TypeError(clash));
  });

  it('write their name with the value of the last one, unless one joins them and the others are excluded', () => {
    class Item {
      @Expose({ name: 'id' })
      itemId = 'first';

      @Expose({ name: 'id' })
      legacyId = 'last';
    }
    class Place {
      @Expose({ name: 'location' })
      @Transform(({ value }) => (value as number[])[0], { toClassOnly: true })
      @Transform(({ obj }: TransformFnParams) => [obj.latitude, obj.longitude], { toPlainOnly: true })
      latitude: number;

      @Expose({ name: 'location' })
      @Exclude({ toPlainOnly: true })
      @Transform(({ value }) => (value as number[])[1], { toClassOnly: true })
      longitude: number;
    }

    expect(instanceToPlain(new Item())).toEqual({ id: 'last' });

    const place = plainToInstance(Place, { location: [45, 9] });
    expect(place).toEqual({ latitude: 45, longitude: 9 });
    expect(instanceToPlain(place)).toEqual({ location: [45, 9] });
  });

  it('read two keys that a naming policy leads to one property as the last one in the plain object', () => {
    // A policy whose toClass takes the dashes and the underscores out.
    const namingPolicy: NamingPolicy = {
      toPlain: name => snakeCaseNaming.toPlain(name),
      toClass: name => name.replace(/[-_]([a-z])/g, (_, letter: string) => letter.toUpperCase()),
    };
    class User {}

    expect(plainToInstance(User, { 'first-name': 'a', first_name: 'b' }, { namingPolicy })).toEqual({ firstName: 'b' });
    expect(plainToInstance(User, { first_name: 'b', 'first-name': 'a' }, { namingPolicy })).toEqual({ firstName: 'a' });
  });
});

describe('@Exclude with groups and versions', () => {
  class User {
    id = 1;

    @Exclude({ groups: ['public'] })
    email = 'ada@example.com';

    @Exclude({ since: 2, until: 4 })
    phone = '1';
  }

  // typestack/class-transformer#202
  it('leaves the property out when the transformation has one of its groups', () => {
    const user = new User();

    expect(instanceToPlain(user, { version: 1 })).toEqual({ id: 1, email: 'ada@example.com', phone: '1' });
    expect(instanceToPlain(user, { version: 1, groups: ['admin'] })).toHaveProperty('email');
    expect(instanceToPlain(user, { version: 1, groups: ['admin', 'public'] })).toEqual({ id: 1, phone: '1' });
    expect(plainToInstance(User, { email: 'x' }, { groups: ['public'] }).email).toBe('ada@example.com');
    expect(plainToInstance(User, { email: 'x' }).email).toBe('x');
    expect(instanceToInstance(Object.assign(new User(), { email: 'x' }), { groups: ['public'] }).email).toBe(
      'ada@example.com',
    );
  });

  // typestack/class-transformer#614
  it('leaves the property out in the versions of its range, and without a version', () => {
    const versionsWithPhone = [1, 2, 3, 4].filter(version => 'phone' in instanceToPlain(new User(), { version }));

    expect(versionsWithPhone).toEqual([1, 4]);
    expect(instanceToPlain(new User())).toEqual({ id: 1, email: 'ada@example.com' });
    expect(plainToInstance(User, { phone: '2' }).phone).toBe('1');
    expect(plainToInstance(User, { phone: '2' }, { version: 4 }).phone).toBe('2');
  });

  it('leaves the property out when one of several @Exclude applies, of the class or of an ancestor', () => {
    class Person {
      @Exclude({ groups: ['guest'] })
      name = 'Ada';
    }
    class Employee extends Person {
      @Exclude({ groups: ['public'], toPlainOnly: true })
      @Exclude({ until: 2, toClassOnly: true })
      override name = 'Ada';
    }
    const groupsWithName = (groups: string[]) => 'name' in instanceToPlain(new Employee(), { groups });

    expect(groupsWithName(['public'])).toBe(false);
    expect(groupsWithName(['guest'])).toBe(false);
    expect(groupsWithName(['admin'])).toBe(true);
    expect('name' in instanceToPlain(new Employee())).toBe(true);
    expect(plainToInstance(Employee, { name: 'x' }, { groups: ['public'], version: 2 }).name).toBe('x');
    expect(plainToInstance(Employee, { name: 'x' }, { groups: ['public'], version: 1 }).name).toBe('Ada');
    expect(plainToInstance(Employee, { name: 'x' }, { groups: ['guest'], version: 2 }).name).toBe('Ada');
  });

  it('wins over @Expose when it applies, whatever class of the hierarchy it is on', () => {
    class Person {
      @Expose({ name: 'full_name', groups: ['admin', 'public'] })
      @Exclude({ groups: ['public'] })
      name = 'Ada';
    }
    class User extends Person {
      @Expose()
      override name = 'Ada';
    }

    expect(instanceToPlain(new Person(), { groups: ['admin'] })).toEqual({ full_name: 'Ada' });
    expect(instanceToPlain(new Person(), { groups: ['admin', 'public'] })).toEqual({});
    expect(instanceToPlain(new User(), { groups: ['public'] })).toEqual({});
    expect(instanceToPlain(new User(), { groups: ['admin'] })).toEqual({ name: 'Ada' });
  });
});

describe('@Exclude and @Expose with options on a class', () => {
  // typestack/class-transformer#289
  it('set the strategy of the direction that they name only', () => {
    @Exclude({ toPlainOnly: true })
    class WrittenInPart {
      @Expose()
      id = 1;

      password = 'secret';
    }
    @Exclude({ toClassOnly: true })
    class ReadInPart {
      @Expose()
      id = 1;

      role = 'user';
    }
    const plain = { id: 2, password: 'x', role: 'admin' };

    expect(instanceToPlain(new WrittenInPart())).toEqual({ id: 1 });
    expect(plainToInstance(WrittenInPart, plain)).toEqual({ id: 2, password: 'x', role: 'admin' });
    expect(instanceToPlain(new ReadInPart())).toEqual({ id: 1, role: 'user' });
    expect(plainToInstance(ReadInPart, plain)).toEqual({ id: 2, role: 'user' });
    expect(instanceToInstance(Object.assign(new ReadInPart(), { id: 2, role: 'admin' }))).toEqual({
      id: 2,
      role: 'user',
    });
  });

  it('set the strategy of the groups and versions that they name only', () => {
    @Exclude({ groups: ['public'] })
    @Expose({ since: 2 })
    class User {
      @Expose()
      id = 1;

      email = 'ada@example.com';
    }
    const keys = (options: object) => Object.keys(instanceToPlain(new User(), options)).sort();

    expect(keys({ version: 1, groups: ['public'] })).toEqual(['id']);
    expect(keys({ version: 1, groups: ['admin'] })).toEqual(['email', 'id']);
    // The strategy of @Expose() wins over the one of the options.
    expect(keys({ version: 1, strategy: 'excludeAll' })).toEqual(['id']);
    expect(keys({ version: 2, strategy: 'excludeAll' })).toEqual(['email', 'id']);
    // Both apply: the class has no strategy, as with both decorators and no options.
    expect(keys({ version: 2, groups: ['public'] })).toEqual(['email', 'id']);
    expect(keys({ version: 2, groups: ['public'], strategy: 'excludeAll' })).toEqual(['id']);
  });

  it('leave the strategy to the nearest ancestor whose decorator applies', () => {
    @Exclude()
    class Person {
      @Expose()
      id = 1;

      password = 'secret';
    }
    @Expose({ groups: ['admin'] })
    class User extends Person {}

    expect(instanceToPlain(new User())).toEqual({ id: 1 });
    expect(instanceToPlain(new User(), { groups: ['guest'] })).toEqual({ id: 1 });
    expect(instanceToPlain(new User(), { groups: ['admin'] })).toEqual({ id: 1, password: 'secret' });
  });
});

describe('toClassOnly and toPlainOnly together', () => {
  it('limit a decorator to no direction', () => {
    const both = { toClassOnly: true, toPlainOnly: true };
    class User {
      @Expose({ name: 'full_name', ...both })
      @Transform(({ value }) => `${String(value)}!`, both)
      name = '';

      @Exclude(both)
      password = '';
    }

    const user = plainToInstance(User, { full_name: 'Ada', password: 'x' });

    expect(user).toEqual({ name: 'Ada!', password: '' });
    expect(instanceToPlain(user)).toEqual({ full_name: 'Ada!!' });
  });
});

describe('the groups of the transformations of a class', () => {
  it('count in each transformation by themselves, whatever the others had', () => {
    class User {
      @Expose({ groups: ['admin'] })
      email = 'ada@example.com';

      @Expose({ since: 2 })
      plan = 'pro';

      @Transform(({ value }) => (value as number) + 1, { groups: ['admin'] })
      visits = 0;
    }
    const user = new User();
    const [admin, guest] = [{ groups: ['admin'] }, { groups: ['guest'], version: 1 }];

    for (let round = 0; round < 3; round++) {
      expect(instanceToPlain(user, admin)).toEqual({ email: 'ada@example.com', plan: 'pro', visits: 1 });
      expect(instanceToPlain(user, guest)).toEqual({ visits: 0 });
      expect(instanceToPlain(user)).toEqual({ plan: 'pro', visits: 0 });
      expect(plainToInstance(User, { email: 'x' }, admin).email).toBe('x');
      expect(plainToInstance(User, { email: 'x' }, guest).email).toBe('ada@example.com');
    }
  });

  it('count in the transformations that a function of another one makes too', () => {
    class Child {
      @Expose({ groups: ['inner'] })
      secret = 'secret';

      name = 'child';
    }
    class Parent {
      first = new Child();

      @Transform(({ obj }: TransformFnParams) => instanceToPlain(obj.first, { groups: ['inner'] }))
      inner = null;

      last = new Child();
    }

    expect(instanceToPlain(new Parent(), { groups: ['outer'] })).toEqual({
      first: { name: 'child' },
      inner: { secret: 'secret', name: 'child' },
      last: { name: 'child' },
    });
  });
});

it('each version gets its own properties, however many versions take turns', () => {
  const versions = Array.from({ length: 12 }, (_item, index) => index);
  class Release {}
  for (const version of versions) Expose({ since: version, until: version + 1 })(Release.prototype, `in${version}`);
  const plain = Object.fromEntries(versions.map(version => [`in${version}`, version]));

  for (const version of [...versions, ...versions, 0, 1, 0, 1]) {
    expect(plainToInstance(Release, plain, { version })).toEqual({ [`in${version}`]: version });
  }
});
