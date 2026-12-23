import 'reflect-metadata';
import {
  type ClassTransformOptions,
  defaultMetadataStorage,
  Discriminator,
  Exclude,
  Expose,
  instanceToInstance,
  instanceToInstanceAsync,
  instanceToPlain,
  instanceToPlainAsync,
  plainToInstance,
  plainToInstanceAsync,
  Transform,
  TransformInstanceToInstance,
  TransformInstanceToPlain,
  TransformPlainToInstance,
  Type,
} from '../../src/index';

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

it('ignoreDecorators keeps, with excludeExtraneousValues, the properties decorated for the direction only', () => {
  class User {
    @Expose()
    id = 1;

    @Expose({ toClassOnly: true })
    token = 'secret';
  }
  const options = { ignoreDecorators: true, excludeExtraneousValues: true };

  expect(instanceToPlain(new User(), options)).toEqual({ id: 1 });
  expect(plainToInstance(User, { id: 2, token: 'new' }, options)).toEqual({ id: 2, token: 'new' });
});

/** Transforms an object with the properties given: into an instance, or out of one, or both. */
type Run = (cls: new () => object, properties: object, options?: ClassTransformOptions) => unknown;

const make = (cls: new () => object, properties: object): object => Object.assign(new cls(), properties);
const toInstance: [string, Run][] = [
  ['plainToInstance', (cls, value, options) => plainToInstance(cls, value, options)],
  ['plainToInstanceAsync', (cls, value, options) => plainToInstanceAsync(cls, value, options)],
  ['instanceToInstance', (cls, value, options) => instanceToInstance(make(cls, value), options)],
  ['instanceToInstanceAsync', (cls, value, options) => instanceToInstanceAsync(make(cls, value), options)],
];
const toPlain: [string, Run][] = [
  ['instanceToPlain', (cls, value, options) => instanceToPlain(make(cls, value), options)],
  ['instanceToPlainAsync', (cls, value, options) => instanceToPlainAsync(make(cls, value), options)],
];
const ignore = { ignoreDecorators: true };

// typestack/class-transformer#152, #1471
describe.each([...toInstance, ...toPlain])('ignoreDecorators and @Transform, in %s', (_name, run) => {
  it('calls no function, of an ancestor and of the nested classes that @Type names either', async () => {
    const mask = jest.fn(() => '***');
    class Card {
      @Transform(mask)
      number: string;
    }
    class Person {
      @Transform(mask)
      phone: string;
    }
    class User extends Person {
      @Transform(mask)
      @Transform(mask)
      email: string;

      @Type(() => Card)
      cards: Card[];
    }
    const value = { phone: '1', email: '2', cards: [{ number: '3' }] };
    const masked = { phone: '***', email: '***', cards: [{ number: '***' }] };

    expect(await run(User, value, ignore)).toEqual(value);
    expect(mask).not.toHaveBeenCalled();
    // Each transformation follows its own options, whatever the one before it said of the same classes.
    expect(await run(User, value)).toEqual(masked);
    expect(await run(User, value, ignore)).toEqual(value);
  });
});

describe('ignoreDecorators and the classes of the values', () => {
  function shapes() {
    @Discriminator({ property: 'kind', subTypes: () => [{ name: 'circle', value: Circle }] })
    abstract class Shape {
      @Transform(() => 'unused')
      label: string;
    }

    class Circle extends Shape {}

    class Drawing {
      @Type(() => Date)
      @Transform(() => 'unused')
      date: Date;

      @Type(() => Shape)
      main: Shape;
    }

    return { Circle, Drawing };
  }

  const date = '2026-12-16T10:00:00.000Z';

  it.each(toInstance)('makes the instances that @Type and @Discriminator name, in %s', async (name, run) => {
    const { Circle, Drawing } = shapes();
    const main = name.startsWith('plain') ? { kind: 'circle', label: 'a' } : make(Circle, { label: 'a' });
    const drawing = (await run(Drawing, { date, main }, ignore)) as InstanceType<typeof Drawing>;

    expect(drawing.date).toEqual(new Date(date));
    expect(drawing.main).toBeInstanceOf(Circle);
    expect(drawing.main.label).toBe('a');
  });

  it.each(toPlain)('writes the name that @Discriminator gives, in %s', async (_name, run) => {
    const { Circle, Drawing } = shapes();

    expect(await run(Drawing, { main: make(Circle, { label: 'a' }) }, ignore)).toEqual({
      main: { kind: 'circle', label: 'a' },
    });
  });
});

describe('ignoreDecorators given to the decorators of methods', () => {
  it('calls no function of @Transform', () => {
    class User {
      @Transform(() => '***')
      phone: string;
    }
    const user = Object.assign(new User(), { phone: '1' });

    class Users {
      @TransformPlainToInstance(User, ignore)
      read(): unknown {
        return { phone: '1' };
      }

      @TransformInstanceToPlain(ignore)
      write(): unknown {
        return user;
      }

      @TransformInstanceToInstance(ignore)
      copy(): unknown {
        return user;
      }
    }
    const users = new Users();

    expect([users.read(), users.write(), users.copy()]).toStrictEqual([user, { phone: '1' }, user]);
  });
});
