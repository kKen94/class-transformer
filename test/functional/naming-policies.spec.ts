import {
  Exclude,
  Expose,
  instanceToInstance,
  instanceToPlain,
  type NamingPolicy,
  plainToInstance,
  snakeCaseNaming,
  Transform,
  Type,
} from '../../src/index';

const naming = { namingPolicy: snakeCaseNaming };

describe('snakeCaseNaming', () => {
  it.each([
    ['id', 'id'],
    ['userId', 'user_id'],
    ['userID', 'user_id'],
    ['XMLHttpRequest', 'xml_http_request'],
    ['addressLine1', 'address_line1'],
    ['line1Text', 'line1_text'],
    ['utf8String', 'utf8_string'],
    ['iOS', 'i_os'],
    ['ID', 'id'],
    ['_id', '_id'],
    ['__v', '__v'],
    ['already_snake', 'already_snake'],
  ])('writes the property %s as %s', (property, plainName) => {
    expect(snakeCaseNaming.toPlain(property)).toBe(plainName);
  });

  it.each([
    ['user_id', 'userId'],
    ['xml_http_request', 'xmlHttpRequest'],
    ['address_line1', 'addressLine1'],
    ['line1_text', 'line1Text'],
    ['_id', '_id'],
    ['__v', '__v'],
    ['a_1', 'a_1'],
  ])('reads the plain name %s as %s', (plainName, property) => {
    expect(snakeCaseNaming.toClass?.(plainName)).toBe(property);
  });

  it('cannot be changed', () => {
    expect(Object.isFrozen(snakeCaseNaming)).toBe(true);
  });
});

describe('the namingPolicy option', () => {
  class Address {
    streetName = '';
    zipCode = '';
  }

  class User {
    userId = 0;
    firstName = '';

    @Type(() => Address)
    homeAddress: Address;

    @Type(() => Date)
    createdAt: Date;
  }

  it('writes the properties of instances under their plain names', () => {
    const user = Object.assign(new User(), {
      userId: 1,
      firstName: 'Ada',
      homeAddress: Object.assign(new Address(), { streetName: 'Main', zipCode: '1' }),
      createdAt: new Date(0),
    });

    expect(instanceToPlain(user, naming)).toEqual({
      user_id: 1,
      first_name: 'Ada',
      home_address: { street_name: 'Main', zip_code: '1' },
      created_at: new Date(0),
    });
  });

  it('reads the plain names back into the properties, nested classes included', () => {
    const user = plainToInstance(
      User,
      { user_id: 1, first_name: 'Ada', home_address: { street_name: 'Main' }, created_at: '1970-01-01T00:00:00Z' },
      naming,
    );

    expect(user).toBeInstanceOf(User);
    expect(user.userId).toBe(1);
    expect(user.firstName).toBe('Ada');
    expect(user.homeAddress).toBeInstanceOf(Address);
    expect(user.homeAddress.streetName).toBe('Main');
    expect(user.createdAt).toEqual(new Date(0));
    expect(Object.keys(user)).toEqual(['userId', 'firstName', 'homeAddress', 'createdAt']);
  });

  it('round-trips an instance', () => {
    const user = plainToInstance(User, { user_id: 7, first_name: 'Bob', home_address: { zip_code: '2' } }, naming);

    expect(plainToInstance(User, instanceToPlain(user, naming), naming)).toEqual(user);
  });

  it('knows a property that new instances lack by its decorator', () => {
    class Event {}
    Type(() => Date)(Event.prototype, 'startsAt');
    const upper: NamingPolicy = { toPlain: name => name.toUpperCase() };
    const start = new Date(0);

    expect(plainToInstance(Event, { STARTSAT: 0 }, { namingPolicy: upper })).toEqual({ startsAt: start });
    // Its name in the class is no unknown key, which would be copied.
    expect(plainToInstance(Event, { startsAt: 0 }, naming)).toEqual({});
  });

  it('fills a property known by its decorators only, such as an accessor', () => {
    class Account {
      #balance = 0;

      @Expose()
      get openingBalance(): number {
        return this.#balance;
      }

      set openingBalance(value: number) {
        this.#balance = value;
      }
    }
    const account = plainToInstance(Account, { opening_balance: 10 }, naming);

    expect(account.openingBalance).toBe(10);
    expect(instanceToPlain(account, naming)).toEqual({ opening_balance: 10 });
  });

  it('reads a known property under its plain name only, never under its name in the class', () => {
    const user = plainToInstance(User, { userId: 1, user_id: 2 }, naming);

    expect(user.userId).toBe(2);
    expect(plainToInstance(User, { userId: 1 }, naming).userId).toBe(0);
  });

  it('gives the other keys to toClass of the policy, or keeps them as they are without it', () => {
    const kebab: NamingPolicy = {
      toPlain: name => name.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`),
    };
    const snake = plainToInstance(User, { nick_name: 'ada' }, naming) as User & Record<string, unknown>;
    const kept = plainToInstance(User, { 'nick-name': 'ada' }, { namingPolicy: kebab }) as User &
      Record<string, unknown>;

    expect(snake.nickName).toBe('ada');
    expect(Object.hasOwn(snake, 'nick_name')).toBe(false);
    expect(kept['nick-name']).toBe('ada');
  });

  it('drops the keys that fill no known property with excludeExtraneousValues', () => {
    class Profile {
      @Expose()
      displayName: string;
    }
    const profile = plainToInstance(
      Profile,
      { display_name: 'Ada', displayName: 'Bob', other_key: 1 },
      { ...naming, excludeExtraneousValues: true },
    );

    expect(profile).toEqual(Object.assign(new Profile(), { displayName: 'Ada' }));
  });

  it('lets the name and the path of @Expose win over the policy', () => {
    class Order {
      @Expose({ name: 'ID' })
      orderId: number;

      @Expose({ path: ['customerInfo', 'fullName'] })
      customerName: string;

      totalPrice: number;
    }
    const order = plainToInstance(
      Order,
      { ID: 1, customerInfo: { fullName: 'Ada' }, total_price: 3, order_id: 9 },
      naming,
    );

    expect(order).toEqual(Object.assign(new Order(), { orderId: 1, customerName: 'Ada', totalPrice: 3 }));
    expect(instanceToPlain(order, naming)).toEqual({ ID: 1, total_price: 3, customerInfo: { fullName: 'Ada' } });
  });

  it('names a property that has the name that another one takes in plain objects', () => {
    class Account {
      @Expose({ name: 'userId' })
      externalId = 0;

      userId = 0;
    }
    const account = plainToInstance(Account, { userId: 1, user_id: 2 }, naming);

    expect(account).toEqual({ externalId: 1, userId: 2 });
    expect(instanceToPlain(account, naming)).toEqual({ userId: 1, user_id: 2 });

    // The same without the property in the class: toClass names it.
    class Import {
      @Expose({ name: 'userId' })
      externalId = 0;
    }
    expect(plainToInstance(Import, { userId: 1, user_id: 2 }, naming)).toEqual({ externalId: 1, userId: 2 });
  });

  it('keeps the keys of Maps, of records and of objects without a class, which are data', () => {
    class Settings {
      @Type(() => String, { collection: Map })
      byKey: Map<string, string>;

      @Type(() => Address, { collection: Object })
      addressesByName: Record<string, Address>;

      freeForm: Record<string, unknown>;

      @Type(() => Object)
      moreData: Record<string, unknown>;
    }
    const plain = {
      by_key: { someKey: 'a' },
      addresses_by_name: { homeAddress: { street_name: 'Main' } },
      free_form: { innerKey: { deepKey: 1 } },
      more_data: { innerKey: { deepKey: 1 }, other_key: 2 },
    };
    const settings = plainToInstance(Settings, plain, naming);

    expect([...settings.byKey.keys()]).toEqual(['someKey']);
    expect(Object.keys(settings.addressesByName)).toEqual(['homeAddress']);
    expect(settings.addressesByName.homeAddress?.streetName).toBe('Main');
    expect(settings.freeForm).toEqual(plain.free_form);
    expect(settings.moreData).toEqual(plain.more_data);
    expect(instanceToPlain(settings, naming)).toEqual({
      ...plain,
      addresses_by_name: { homeAddress: { street_name: 'Main', zip_code: '' } },
    });
    expect(instanceToPlain({ someKey: { innerKey: 1 } }, naming)).toEqual({ someKey: { innerKey: 1 } });
  });

  it('keeps the names in instanceToInstance', () => {
    const user = Object.assign(new User(), { userId: 1 });

    expect(Object.keys(instanceToInstance(user, naming))).toEqual(['userId', 'firstName', 'homeAddress', 'createdAt']);
  });

  it('still applies @Exclude, groups and @Transform by the names of the properties in the class', () => {
    class Secret {
      @Exclude({ toPlainOnly: true })
      passwordHash = '';

      @Expose({ groups: ['admin'] })
      lastLogin = '';

      @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
      userName = '';
    }
    const secret = Object.assign(new Secret(), { passwordHash: 'h', lastLogin: 'today', userName: ' ada ' });

    expect(instanceToPlain(secret, naming)).toEqual({ user_name: 'ada' });
    expect(instanceToPlain(secret, { ...naming, groups: ['admin'] })).toEqual({
      last_login: 'today',
      user_name: 'ada',
    });
    expect(plainToInstance(Secret, { password_hash: 'x', user_name: ' bob ' }, naming)).toEqual(
      Object.assign(new Secret(), { passwordHash: 'x', userName: 'bob' }),
    );
  });

  it.each<[title: string, namingPolicy: NamingPolicy, plain: object]>([
    ['snakeCaseNaming', snakeCaseNaming, { user_name: 'ada', last_ip: '::1' }],
    ['a policy without toClass', { toPlain: name => name.toUpperCase() }, { USERNAME: 'ada', LASTIP: '::1' }],
  ])('is followed with ignoreDecorators, which ignores the decorators only: %s', (_, namingPolicy, plain) => {
    class Renamed {
      @Expose({ name: 'other' })
      userName = '';

      @Exclude()
      lastIP = '';
    }
    class Clash {
      userId = 1;

      @Exclude()
      userID = 2;
    }
    const options = { namingPolicy, ignoreDecorators: true };
    const user = Object.assign(new Renamed(), { userName: 'ada', lastIP: '::1' });

    expect(instanceToPlain(user, options)).toEqual(plain);
    expect(plainToInstance(Renamed, plain, options)).toEqual(user);
    // Each property has one spelling, and each name one property.
    expect(plainToInstance(Renamed, { userName: 'bob', lastIP: '::2' }, options)).toEqual(new Renamed());
    expect(() => plainToInstance(Clash, {}, options)).toThrow(TypeError);
  });

  it('throws a TypeError when two properties have one plain name, in both directions', () => {
    class Clash {
      userId = 1;
      userID = 2;
    }
    const message =
      'The properties userId and userID of Clash take one place in plain objects, user_id: give one of them another ' +
      'name or path with @Expose.';

    expect(() => instanceToPlain(new Clash(), naming)).toThrow(new TypeError(message));
    expect(() => plainToInstance(Clash, { user_id: 1 }, naming)).toThrow(new TypeError(message));
  });

  it('lets a property that the transformation leaves out share the name of another one', () => {
    class Account {
      userId = 1;

      @Exclude()
      userID = 2;
    }
    class Grouped {
      userId = 1;

      @Expose({ groups: ['admin'] })
      userID = 2;
    }

    for (const cls of [Account, Grouped]) {
      expect(plainToInstance(cls, { user_id: 7 }, naming)).toEqual({ userId: 7, userID: 2 });
      expect(instanceToPlain(new cls(), naming)).toEqual({ user_id: 1 });
    }
    expect(() => plainToInstance(Grouped, { user_id: 7 }, { ...naming, groups: ['admin'] })).toThrow(TypeError);
  });

  it('reads the properties under their plain names with ignoreDecorators and excludeExtraneousValues', () => {
    class Account {
      @Expose({ name: 'other' })
      userId: number;
    }
    const options = { ...naming, ignoreDecorators: true, excludeExtraneousValues: true };

    expect(plainToInstance(Account, { user_id: 1, extra: 2 }, options)).toEqual({ userId: 1 });
    expect(plainToInstance(Account, { userId: 1, other: 2 }, options)).toEqual({ userId: undefined });
    expect(instanceToPlain(Object.assign(new Account(), { userId: 1 }), options)).toEqual({ user_id: 1 });
  });

  it('names a property whose @Expose gives an empty name, which is no name, by the policy', () => {
    class Unnamed {
      @Expose({ name: '' })
      userName = '';
    }

    expect(instanceToPlain(Object.assign(new Unnamed(), { userName: 'ada' }), naming)).toEqual({ user_name: 'ada' });
    expect(plainToInstance(Unnamed, { user_name: 'bob' }, naming).userName).toBe('bob');
  });

  it('round-trips through a policy of its own', () => {
    const kebab: NamingPolicy = {
      toPlain: name => name.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`),
      toClass: name => name.replace(/-([a-z])/g, (_dash, letter: string) => letter.toUpperCase()),
    };
    const user = Object.assign(new User(), { userId: 3, firstName: 'Cy' });
    const plain = instanceToPlain(user, { namingPolicy: kebab });

    expect(plain).toEqual({ 'user-id': 3, 'first-name': 'Cy' });
    expect(plainToInstance(User, plain, { namingPolicy: kebab })).toEqual(user);
  });
});
