import 'reflect-metadata';
import { instanceToInstance, instanceToPlain, plainToInstance } from '../../src/index';
import { defaultMetadataStorage } from '../../src/metadata/default-metadata-storage';
import { Exclude, Expose } from '../../src/decorators';

describe('ignoring specific decorators', () => {
  it('when ignoreDecorators is set to true it should ignore all decorators', () => {
    defaultMetadataStorage.clear();

    class User {
      id: number;

      @Expose({ name: 'lala' })
      firstName: string;

      @Expose({ groups: ['user'] })
      lastName: string;

      @Exclude()
      password: string;
    }

    const user = new User();
    user.firstName = 'Umed';
    user.lastName = 'Khudoiberdiev';
    user.password = 'imnosuperman';

    const plainedUser = instanceToPlain(user, { ignoreDecorators: true });
    expect(plainedUser).toEqual({
      firstName: 'Umed',
      lastName: 'Khudoiberdiev',
      password: 'imnosuperman',
    });
  });
});

// The decorators on a class are ignored too: @Exclude() on a class, or on the ancestor that a subclass takes its
// strategy from, leaves no property out.
describe('ignoreDecorators with @Exclude() on a class', () => {
  // The classes are defined in each test, which another test of this file clearing the metadata cannot reach.
  function users() {
    @Exclude()
    class User {
      @Expose()
      id: number;

      password: string;
    }

    class Customer extends User {}

    return { User, Customer };
  }

  const plain = { id: 1, password: 'secret' };

  it.each([['User'], ['Customer']] as const)('copies every property of %s, in every direction', name => {
    const cls = users()[name];
    const options = { ignoreDecorators: true };
    const expected = Object.assign(new cls(), plain);

    expect(instanceToPlain(Object.assign(new cls(), plain), options)).toStrictEqual(plain);
    expect(instanceToInstance(Object.assign(new cls(), plain), options)).toStrictEqual(expected);
    expect(plainToInstance(cls, plain, options)).toStrictEqual(expected);
  });

  it.each([['User'], ['Customer']] as const)(
    'keeps only the decorated properties of %s with excludeExtraneousValues',
    name => {
      const cls = users()[name];
      const options = { ignoreDecorators: true, excludeExtraneousValues: true };
      const expected = Object.assign(new cls(), { id: 1 });

      expect(instanceToPlain(Object.assign(new cls(), plain), options)).toStrictEqual({ id: 1 });
      expect(instanceToInstance(Object.assign(new cls(), plain), options)).toStrictEqual(expected);
      expect(plainToInstance(cls, plain, options)).toStrictEqual(expected);
    },
  );
});
