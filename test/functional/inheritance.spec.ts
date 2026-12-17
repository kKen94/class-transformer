import 'reflect-metadata';
import {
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

describe('@Exclude() on a class', () => {
  it('sets the strategy of that class only, never of its subclasses', () => {
    @Exclude()
    class User {
      @Expose()
      id: number;

      password: string;
    }

    class Customer extends User {}

    @Exclude()
    class Employee extends User {}

    const withPassword = <T extends User>(user: T): T => Object.assign(user, { id: 1, password: 'secret' });

    expect(instanceToPlain(withPassword(new User()))).toStrictEqual({ id: 1 });
    expect(instanceToPlain(withPassword(new Customer()))).toStrictEqual({ id: 1, password: 'secret' });
    expect(instanceToPlain(withPassword(new Employee()))).toStrictEqual({ id: 1 });
  });
});
