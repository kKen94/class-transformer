import 'reflect-metadata';
import {
  type ClassConstructor,
  Exclude,
  Expose,
  instanceToInstance,
  instanceToPlain,
  plainToInstance,
  Transform,
  Type,
} from '../../src/index';
import { defaultMetadataStorage } from '../../src/metadata/default-metadata-storage';

describe('inheritance', () => {
  it('decorators should work inside a base class', () => {
    defaultMetadataStorage.clear();

    class Contact {
      @Transform(({ value }) => (value as string).toUpperCase())
      name: string;
      @Type(() => Date)
      birthDate: Date;
    }

    class User extends Contact {
      @Type(() => Number)
      id: number;
      email: string;
    }

    class Student extends User {
      @Transform(({ value }) => (value as string).toUpperCase())
      university: string;
    }

    const plainStudent = {
      name: 'Johny Cage',
      university: 'mit',
      birthDate: new Date(1967, 2, 1).toISOString(),
      id: 100,
      email: 'johnny.cage@gmail.com',
    };

    const classedStudent = plainToInstance(Student, plainStudent);
    expect(classedStudent.name).toEqual('JOHNY CAGE');
    expect(classedStudent.university).toEqual('MIT');
    expect(classedStudent.birthDate.getTime()).toEqual(new Date(1967, 2, 1).getTime());
    expect(classedStudent.id).toEqual(plainStudent.id);
    expect(classedStudent.email).toEqual(plainStudent.email);
  });
});

// A subclass that narrows an @Expose of its parent, to groups or versions, must not get the parent's wider exposure:
// a client would otherwise set a property that only some callers may set. The classes are declared in each test, after
// the clear() of the first one.
describe('a property that a class and its parent both expose', () => {
  function accounts() {
    class Account {
      @Expose()
      role = 'user';
    }

    class AdminEditableAccount extends Account {
      @Expose({ groups: ['admin'] })
      override role = 'user';
    }

    class VersionedAccount extends Account {
      @Expose({ since: 2, until: 3 })
      override role = 'user';
    }

    return { Account, AdminEditableAccount, VersionedAccount };
  }

  const admin = <T extends { role: string }>(account: T): T => Object.assign(account, { role: 'admin' });

  it('takes the groups of the class, which win over its parent', () => {
    const { Account, AdminEditableAccount } = accounts();

    expect(plainToInstance(Account, { role: 'admin' }).role).toBe('admin');
    expect(plainToInstance(AdminEditableAccount, { role: 'admin' }).role).toBe('user');
    expect(plainToInstance(AdminEditableAccount, { role: 'admin' }, { groups: ['admin'] }).role).toBe('admin');
    expect(instanceToPlain(admin(new AdminEditableAccount()))).toStrictEqual({});
    expect(instanceToPlain(admin(new AdminEditableAccount()), { groups: ['admin'] })).toStrictEqual({ role: 'admin' });
    expect(instanceToInstance(admin(new AdminEditableAccount())).role).toBe('user');
  });

  it('takes the versions of the class, which win over its parent', () => {
    const { VersionedAccount } = accounts();

    expect(plainToInstance(VersionedAccount, { role: 'admin' }, { version: 1 }).role).toBe('user');
    expect(plainToInstance(VersionedAccount, { role: 'admin' }, { version: 2 }).role).toBe('admin');
    expect(plainToInstance(VersionedAccount, { role: 'admin' }, { version: 3 }).role).toBe('user');
    expect(instanceToPlain(admin(new VersionedAccount()), { version: 1 })).toStrictEqual({});
  });
});

// A class without @Exclude() or @Expose() of its own takes the strategy of its nearest ancestor that has one: a subclass
// of a class that exposes only some of its properties never transforms the others.
describe('a property to which a class and its parent both give a type', () => {
  it('takes the one of the class, or else of its nearest ancestor that gives one', () => {
    class Photo {
      size = 0;
    }
    class Portrait extends Photo {}
    class Page {
      @Type(() => Photo)
      cover: Photo;
    }
    class Profile extends Page {
      @Type(() => Portrait)
      override cover = new Portrait();
    }
    class PublicProfile extends Profile {}
    const typeIn = (cls: ClassConstructor<Page>) => plainToInstance(cls, { cover: { size: 1 } }).cover.constructor;

    expect(typeIn(Page)).toBe(Photo);
    expect(typeIn(Profile)).toBe(Portrait);
    expect(typeIn(PublicProfile)).toBe(Portrait);
  });
});

describe('@Exclude() and @Expose() on a class', () => {
  function users() {
    @Exclude()
    class User {
      @Expose()
      id: number;

      password: string;
    }

    class Customer extends User {}

    class VipCustomer extends Customer {}

    @Expose()
    class Employee extends User {}

    class Manager extends Employee {}

    @Exclude()
    @Expose()
    class Guest extends User {}

    class Visitor extends Guest {}

    return { User, Customer, VipCustomer, Employee, Manager, Guest, Visitor };
  }

  const withPassword = <T extends object>(user: T): T => Object.assign(user, { id: 1, password: 'secret' });
  const plain = { id: 1, password: 'secret' };

  it('set the strategy of the subclasses that have neither, from their nearest ancestor that has one', () => {
    const { User, Customer, VipCustomer } = users();

    for (const cls of [User, Customer, VipCustomer]) {
      expect(instanceToPlain(withPassword(new cls()))).toStrictEqual({ id: 1 });
      for (const result of [instanceToInstance(withPassword(new cls())), plainToInstance(cls, plain)]) {
        expect(result).toBeInstanceOf(cls);
        expect(result.id).toBe(1);
        expect(result.password).toBeUndefined();
      }
    }
  });

  it('let a class with one of its own keep it, and give it to its subclasses', () => {
    const { Employee, Manager } = users();

    for (const cls of [Employee, Manager]) {
      expect(instanceToPlain(withPassword(new cls()))).toStrictEqual(plain);
      expect(instanceToInstance(withPassword(new cls())).password).toBe('secret');
      expect(plainToInstance(cls, plain).password).toBe('secret');
    }
  });

  it('let a class with both take the strategy of the options, and its subclasses too', () => {
    const { Guest, Visitor } = users();

    for (const cls of [Guest, Visitor]) {
      expect(instanceToPlain(withPassword(new cls()))).toStrictEqual(plain);
      expect(instanceToPlain(withPassword(new cls()), { strategy: 'excludeAll' })).toStrictEqual({ id: 1 });
    }
  });

  it('win over the strategy of the options, inherited as well', () => {
    const { Customer, Manager } = users();

    expect(instanceToPlain(withPassword(new Customer()), { strategy: 'exposeAll' })).toStrictEqual({ id: 1 });
    expect(instanceToPlain(withPassword(new Manager()), { strategy: 'excludeAll' })).toStrictEqual(plain);
  });

  it('let excludeExtraneousValues keep the properties of a new instance of a subclass of a class with @Expose()', () => {
    @Expose()
    class Settings {
      theme = 'light';
    }

    class UserSettings extends Settings {
      language = 'en';
    }

    const settings = plainToInstance(
      UserSettings,
      { theme: 'dark', language: 'it', extra: 1 },
      { excludeExtraneousValues: true },
    );

    expect(settings).toStrictEqual(Object.assign(new UserSettings(), { theme: 'dark', language: 'it' }));
  });

  it('an @Expose() of the other direction never hides what an ancestor exposes', () => {
    class Contact {
      @Expose({ toPlainOnly: true })
      email = 'ada@example.com';
    }
    class User extends Contact {
      @Expose({ toClassOnly: true, groups: ['admin'] })
      override email = 'ada@example.com';
    }

    expect(instanceToPlain(new User())).toEqual({ email: 'ada@example.com' });
  });
});
