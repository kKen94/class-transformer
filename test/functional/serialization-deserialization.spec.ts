import 'reflect-metadata';
import { instanceToPlain, plainToInstance } from '../../src/index';
import { defaultMetadataStorage } from '../../src/metadata/default-metadata-storage';
import { Exclude } from '../../src/decorators';

describe('serialization and deserialization objects', () => {
  it('should perform serialization and deserialization properly', () => {
    defaultMetadataStorage.clear();

    class User {
      firstName: string;
      lastName: string;
      @Exclude()
      password: string;
    }

    const user = new User();
    user.firstName = 'Umed';
    user.lastName = 'Khudoiberdiev';
    user.password = 'imnosuperman';

    const user1 = new User();
    user1.firstName = 'Dima';
    user1.lastName = 'Zotov';
    user1.password = 'imnosuperman';

    const user2 = new User();
    user2.firstName = 'Bakhrom';
    user2.lastName = 'Baubekov';
    user2.password = 'imnosuperman';

    const users = [user1, user2];
    const plainUser = {
      firstName: 'Umed',
      lastName: 'Khudoiberdiev',
      password: 'imnosuperman',
    };

    const plainUsers = [
      {
        firstName: 'Dima',
        lastName: 'Zotov',
        password: 'imnobatman',
      },
      {
        firstName: 'Bakhrom',
        lastName: 'Baubekov',
        password: 'imnosuperman',
      },
    ];

    const plainedUser = JSON.stringify(instanceToPlain(user));
    expect(plainedUser).toEqual(
      JSON.stringify({
        firstName: 'Umed',
        lastName: 'Khudoiberdiev',
      }),
    );

    const plainedUsers = JSON.stringify(instanceToPlain(users));
    expect(plainedUsers).toEqual(
      JSON.stringify([
        {
          firstName: 'Dima',
          lastName: 'Zotov',
        },
        {
          firstName: 'Bakhrom',
          lastName: 'Baubekov',
        },
      ]),
    );

    const classedUser = plainToInstance(User, JSON.parse(JSON.stringify(plainUser)) as object);
    expect(classedUser).toBeInstanceOf(User);
    expect(classedUser).toEqual({
      firstName: 'Umed',
      lastName: 'Khudoiberdiev',
    });

    const classedUsers = plainToInstance(User, JSON.parse(JSON.stringify(plainUsers)) as unknown[]);
    expect(classedUsers[0]).toBeInstanceOf(User);
    expect(classedUsers[1]).toBeInstanceOf(User);

    const userLike1 = new User();
    userLike1.firstName = 'Dima';
    userLike1.lastName = 'Zotov';

    const userLike2 = new User();
    userLike2.firstName = 'Bakhrom';
    userLike2.lastName = 'Baubekov';

    expect(classedUsers).toEqual([userLike1, userLike2]);
  });

  it('should successfully deserialize object with unknown nested properties', () => {
    defaultMetadataStorage.clear();

    class TestObject {
      prop: string;
    }

    const payload = {
      prop: 'Hi',
      extra: {
        anotherProp: "let's see how this works out!",
      },
    };

    const result = plainToInstance(TestObject, JSON.parse(JSON.stringify(payload)) as object);
    expect(result).toBeInstanceOf(TestObject);
    expect(result.prop).toEqual('Hi');
    // A key that the class does not declare is kept, as a plain object: excludeExtraneousValues drops it.
    expect((result as TestObject & { extra?: unknown }).extra).toEqual({
      anotherProp: "let's see how this works out!",
    });
    expect(Object.hasOwn(plainToInstance(TestObject, payload, { excludeExtraneousValues: true }), 'extra')).toBe(false);
  });

  it('should not overwrite non writable properties on deserialize', () => {
    class TestObject {
      get getterOnlyProp(): string {
        return 'I cannot write!';
      }

      normalProp: string = 'Hello!';
    }

    const payload = {
      getterOnlyProp: 'I CAN write!',
      normalProp: 'Goodbye!',
    };

    const result = plainToInstance(TestObject, JSON.parse(JSON.stringify(payload)) as object);
    expect(result.getterOnlyProp).toEqual('I cannot write!');
    expect(result.normalProp).toEqual('Goodbye!');
  });
});
