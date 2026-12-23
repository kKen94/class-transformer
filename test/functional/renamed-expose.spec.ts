import { Exclude, Expose, instanceToInstance, instanceToPlain, plainToInstance } from '../../src/index';

// A property that @Expose renames keeps its groups, versions and direction: the plain object names it by its exposed
// name, and that name must not open it to everyone (typestack/class-transformer#1832).
it('a key fills the property of its name and those that @Expose() gives that name', () => {
  class User {
    @Expose()
    name: string;

    @Expose({ name: 'name' })
    label: string;
  }

  expect(plainToInstance(User, { name: 'Ada' })).toEqual({ name: 'Ada', label: 'Ada' });
});

describe('a property renamed by @Expose', () => {
  class Note {
    @Expose()
    title: string;

    @Expose({ name: 'secret_note', groups: ['admin'] })
    secretNote: string;

    @Expose({ name: 'new_field', since: 2 })
    newField: string;

    @Expose({ name: 'old_field', until: 2 })
    oldField: string;
  }

  const plain = { title: 'Notes', secret_note: 'hidden', new_field: 'new', old_field: 'old' };

  it('is filled from the plain object only within its groups', () => {
    expect(plainToInstance(Note, plain).secretNote).toBeUndefined();
    expect(plainToInstance(Note, plain, { groups: ['user'] }).secretNote).toBeUndefined();
    expect(plainToInstance(Note, plain, { groups: ['admin'] }).secretNote).toBe('hidden');
  });

  it('is filled from the plain object only within its versions', () => {
    expect(plainToInstance(Note, plain, { version: 1 })).toMatchObject({ newField: undefined, oldField: 'old' });
    expect(plainToInstance(Note, plain, { version: 2 })).toMatchObject({ newField: 'new', oldField: undefined });
  });

  it('keeps its groups with excludeExtraneousValues', () => {
    const note = plainToInstance(Note, plain, { excludeExtraneousValues: true });

    expect(note).toEqual({ title: 'Notes', newField: 'new', oldField: 'old' });
    expect(plainToInstance(Note, plain, { excludeExtraneousValues: true, groups: ['admin'] }).secretNote).toBe(
      'hidden',
    );
  });

  it('keeps its groups with the excludeAll strategy, of the class or of the options', () => {
    class Account {
      @Expose()
      login: string;

      @Expose({ name: 'api_key', groups: ['owner'] })
      apiKey: string;
    }

    @Exclude()
    class LockedAccount {
      @Expose()
      login: string;

      @Expose({ name: 'api_key', groups: ['owner'] })
      apiKey: string;
    }

    const body = { login: 'ana', api_key: 'abc' };

    expect(plainToInstance(LockedAccount, body)).toEqual({ login: 'ana' });
    expect(plainToInstance(LockedAccount, body, { groups: ['owner'] })).toEqual({ login: 'ana', apiKey: 'abc' });
    expect(plainToInstance(Account, body, { strategy: 'excludeAll' })).toEqual({ login: 'ana' });
    expect(plainToInstance(Account, body, { strategy: 'excludeAll', groups: ['owner'] })).toEqual({
      login: 'ana',
      apiKey: 'abc',
    });
  });

  it('is never filled from the plain object under its class name', () => {
    const note = plainToInstance(Note, { secretNote: 'smuggled', newField: 'smuggled' }, { groups: ['admin'] });

    expect(note.secretNote).toBeUndefined();
    expect(note.newField).toBeUndefined();
  });

  it('keeps its groups and versions when transformed to a plain object or to an instance', () => {
    const note = Object.assign(new Note(), { title: 'Notes', secretNote: 'hidden', newField: 'new', oldField: 'old' });

    expect(instanceToPlain(note, { version: 1 })).toEqual({ title: 'Notes', old_field: 'old' });
    expect(instanceToPlain(note, { version: 2, groups: ['admin'] })).toEqual({
      title: 'Notes',
      secret_note: 'hidden',
      new_field: 'new',
    });
    expect(instanceToInstance(note, { version: 1 })).toMatchObject({
      title: 'Notes',
      secretNote: undefined,
      newField: undefined,
    });
  });

  it('keeps the name of its class in a copy made by instanceToInstance', () => {
    class Account {
      @Expose({ name: 'user_name' })
      name: string;

      @Expose({ name: 'full_name' })
      getFullName(): string {
        return `${this.name}!`;
      }
    }
    const account = Object.assign(new Account(), { name: 'Ada' });

    for (const copy of [instanceToInstance(account), instanceToInstance(account, { excludeExtraneousValues: true })]) {
      expect(copy).toBeInstanceOf(Account);
      expect(copy.name).toBe('Ada');
      expect(copy.getFullName()).toBe('Ada!');
      expect(Object.keys(copy)).toEqual(['name']);
    }
  });

  it('keeps its groups with excludeExtraneousValues when transformed to a plain object', () => {
    const note = Object.assign(new Note(), { title: 'Notes', secretNote: 'hidden', extra: 'x' });

    expect(instanceToPlain(note, { excludeExtraneousValues: true })).toEqual({ title: 'Notes' });
    expect(instanceToPlain(note, { excludeExtraneousValues: true, groups: ['admin'] })).toEqual({
      title: 'Notes',
      secret_note: 'hidden',
    });
  });

  it('takes the name of the nearest @Expose of the property', () => {
    class Base {
      @Expose({ name: 'base_label' })
      label: string;
    }

    class Middle extends Base {
      @Expose({ name: 'middle_label' })
      override label = '';
    }

    class Leaf extends Middle {}

    expect(instanceToPlain(Object.assign(new Leaf(), { label: 'a' }))).toEqual({ middle_label: 'a' });
    expect(plainToInstance(Leaf, { base_label: 'b', middle_label: 'c' })).toMatchObject({ label: 'c' });
  });

  it('fills every property exposed under a name that two properties share', () => {
    class Item {
      @Expose({ name: 'id' })
      itemId: string;

      @Expose({ name: 'id' })
      legacyId: string;
    }

    expect(plainToInstance(Item, { id: '7' })).toEqual({ itemId: '7', legacyId: '7' });
  });

  it('is left out by the prefix of its key in the object that is transformed', () => {
    class Item {
      @Expose({ name: '_id' })
      id = 0;

      @Expose({ name: 'note' })
      _note = '';
    }
    const options = { excludePrefixes: ['_'] };
    const item = Object.assign(new Item(), { id: 1, _note: 'n' });
    const plain = instanceToPlain(item, options);

    expect(plain).toEqual({ _id: 1 });
    expect(instanceToInstance(item, options)).toEqual({ id: 1, _note: '' });
    expect(plainToInstance(Item, { _id: 1, note: 'n' }, options)).toEqual({ id: 0, _note: 'n' });
    expect(plainToInstance(Item, plain, { ...options, direction: 'output' })).toEqual({ id: 1, _note: '' });
  });

  it('is a property of a class, never the class itself', () => {
    expect(() => {
      @Expose({ name: 'full_name' })
      class OnClass {}
      return OnClass;
    }).toThrow(new TypeError('@Expose() on a class takes no name: give it to properties.'));
  });

  describe('in one direction only', () => {
    class Profile {
      @Expose({ name: 'display_name', toPlainOnly: true })
      displayName: string;

      @Expose({ name: 'user_name', toClassOnly: true })
      userName: string;

      @Expose({ name: 'pin_code', groups: ['owner'], toPlainOnly: true })
      pinCode: string;
    }

    it('reads the plain object by the names of the exposes that apply to plainToInstance', () => {
      const profile = plainToInstance(Profile, { display_name: 'Ana', displayName: 'Ana B.', user_name: 'ana' });

      expect(profile.displayName).toBe('Ana B.');
      expect(profile.userName).toBe('ana');
    });

    it('writes the plain object with the names of the exposes that apply to instanceToPlain', () => {
      const profile = Object.assign(new Profile(), { displayName: 'Ana', userName: 'ana' });

      expect(instanceToPlain(profile)).toEqual({ display_name: 'Ana', userName: 'ana' });
    });

    it('never opens to everyone the other direction of a property limited to groups', () => {
      expect(plainToInstance(Profile, { pin_code: '1234', pinCode: '1234' }).pinCode).toBeUndefined();
      expect(plainToInstance(Profile, { pinCode: '1234' }, { groups: ['owner'] }).pinCode).toBe('1234');
    });
  });
});
