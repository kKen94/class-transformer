import { defaultMetadataStorage } from '../../src/metadata/default-metadata-storage';
import {
  Discriminator,
  Exclude,
  Expose,
  instanceToInstance,
  instanceToPlain,
  plainToInstance,
  Transform,
  TransformInstanceToInstance,
  TransformInstanceToPlain,
  TransformPlainToInstance,
  Type,
} from '../../src/index';

describe('standard decorators', () => {
  it('apply to fields, accessors, getters and methods', () => {
    class Photo {
      url: string;
    }

    @Exclude()
    class User {
      @Expose({ name: 'full_name' })
      name: string;

      @Expose()
      @Type(() => Photo)
      accessor photo: Photo | undefined;

      @Expose({ toPlainOnly: true })
      get initials(): string {
        return this.name.slice(0, 1);
      }

      @Expose({ toPlainOnly: true })
      greeting(): string {
        return `Hello, ${this.name}`;
      }

      password: string;
    }

    const user = plainToInstance(User, { full_name: 'Umed', photo: { url: 'me.jpg' }, password: 'secret' });
    expect(user.name).toBe('Umed');
    expect(user.photo).toBeInstanceOf(Photo);
    expect(user.password).toBeUndefined();
    expect(instanceToPlain(user)).toEqual({
      full_name: 'Umed',
      photo: { url: 'me.jpg' },
      initials: 'U',
      greeting: 'Hello, Umed',
    });
  });

  it('apply transforms from the top decorator to the bottom one', () => {
    class Item {
      @Transform(({ value }) => `${value as string}a`)
      @Transform(({ value }) => `${value as string}b`)
      code: string;
    }

    expect(plainToInstance(Item, { code: '' }).code).toBe('ab');
  });

  it('keep the metadata of a subclass apart from the one of its parent', () => {
    class Base {
      @Exclude()
      secret: string;

      shared: string;
    }

    class Child extends Base {
      @Exclude()
      extra: string;
    }

    class Sibling extends Base {}

    const plain = { secret: 's', shared: 'x', extra: 'e' };
    expect(plainToInstance(Base, plain)).toEqual({ shared: 'x', extra: 'e' });
    expect(plainToInstance(Child, plain)).toEqual({ shared: 'x' });
    expect(plainToInstance(Sibling, plain)).toEqual({ shared: 'x', extra: 'e' });
    expect(plainToInstance(Sibling, plain)).toBeInstanceOf(Sibling);
  });

  it('let the @Expose of an accessor in a subclass win over the one of its parent', () => {
    class Account {
      @Expose()
      accessor role = 'user';
    }

    class AdminEditableAccount extends Account {
      @Expose({ groups: ['admin'] })
      override accessor role = 'user';
    }

    expect(plainToInstance(Account, { role: 'admin' }).role).toBe('admin');
    expect(plainToInstance(AdminEditableAccount, { role: 'admin' }).role).toBe('user');
    expect(plainToInstance(AdminEditableAccount, { role: 'admin' }, { groups: ['admin'] }).role).toBe('admin');
  });

  it('give their metadata to the storage once the class is defined', () => {
    const exposedDuringDefinition: string[][] = [];
    const exposedBy = (cls: abstract new () => unknown): string[] =>
      defaultMetadataStorage.getExposedMetadatas(cls).map(({ propertyName }) => propertyName);
    const inspect = (value: abstract new () => unknown, context: ClassDecoratorContext): void => {
      void context;
      exposedDuringDefinition.push(exposedBy(value));
    };

    @inspect
    class User {
      @Expose()
      name = 'Umed';
    }

    expect(exposedDuringDefinition).toEqual([[]]);
    expect(exposedBy(User)).toEqual(['name']);
  });

  it('keep their metadata on the class through clear()', () => {
    class User {
      @Transform(({ value }) => (value as number) * 2)
      score: number;
    }

    expect(plainToInstance(User, { score: 1 }).score).toBe(2);
    defaultMetadataStorage.clear();
    expect(plainToInstance(User, { score: 1 }).score).toBe(2);
  });

  it('transform what a method returns', () => {
    class User {
      name: string;

      @Exclude()
      password: string;
    }

    class UserController {
      @TransformInstanceToPlain()
      getUser(): User {
        return Object.assign(new User(), { name: 'Umed', password: 'secret' });
      }
    }

    expect(new UserController().getUser()).toEqual({ name: 'Umed' });
  });

  it('copy instances, fields with initializers included', () => {
    class Settings {
      theme = 'dark';

      @Type(() => Date)
      updatedAt: Date;
    }

    const settings = plainToInstance(Settings, { updatedAt: '2026-12-14T10:00:00.000Z' });
    expect(settings.theme).toBe('dark');
    expect(settings.updatedAt).toBeInstanceOf(Date);
    const copy = instanceToInstance(settings);
    expect(copy).toEqual(settings);
    expect(copy.updatedAt).not.toBe(settings.updatedAt);
  });

  describe('reject', () => {
    it('@Type() without a type function', () => {
      expect(() => {
        class User {
          @Type()
          createdAt: Date;
        }
        return User;
      }).toThrow(
        '@Type() on createdAt needs a type function, such as @Type(() => Photo): standard decorators come without ' +
          'the declared type of the property.',
      );
    });

    it('private and static members', () => {
      expect(() => {
        class User {
          @Expose()
          #secret = 's';

          read(): string {
            return this.#secret;
          }
        }
        return User;
      }).toThrow(
        '@Expose() cannot decorate the private member #secret: only public instance properties are transformed.',
      );

      expect(() => {
        class User {
          @Exclude()
          static count = 0;
        }
        return User;
      }).toThrow(
        '@Exclude() cannot decorate the static member count: only public instance properties are transformed.',
      );
    });

    it('symbol-named members and classes where a member is expected', () => {
      const key = Symbol('key');
      expect(() => {
        class User {
          @Transform(({ value }) => value)
          [key] = 1;
        }
        return User;
      }).toThrow('@Transform() cannot decorate the symbol-named member Symbol(key)');

      const context = { kind: 'class', name: 'User', metadata: {} } as unknown as ClassFieldDecoratorContext;
      expect(() => Type(() => String)(undefined, context)).toThrow(
        '@Type() cannot decorate a class: give it to its properties.',
      );
    });

    it('a compiler without decorator metadata', () => {
      const context = (kind: string) =>
        ({ kind, name: 'name', private: false, static: false, metadata: undefined }) as unknown as DecoratorContext;
      const needs =
        'needs decorator metadata, which this compiler does not provide: use TypeScript 5.2 or later, ' +
        'or experimentalDecorators.';

      expect(() => Expose()(undefined, context('field') as ClassFieldDecoratorContext)).toThrow(`@Expose() ${needs}`);
      expect(() => {
        Discriminator({ property: 'kind', subTypes: [] })(class {}, context('class') as ClassDecoratorContext);
      }).toThrow(`@Discriminator() ${needs}`);
    });

    it.each([
      ['TransformPlainToInstance', () => TransformPlainToInstance(Object)],
      ['TransformInstanceToPlain', TransformInstanceToPlain],
      ['TransformInstanceToInstance', TransformInstanceToInstance],
    ])('@%s() on fields', (name, decorate) => {
      const context = { kind: 'field', name: 'name', metadata: {} } as unknown as ClassMethodDecoratorContext;
      expect(() => decorate()(() => undefined, context)).toThrow(`@${name}() can decorate methods and getters only.`);
    });
  });

  // Babel and esbuild attach the metadata under this registered symbol where the runtime lacks Symbol.metadata.
  it('attach their metadata where the other compilers look for it', () => {
    class User {
      @Expose({ name: 'full_name' })
      name = 'Ada';
    }

    expect(Object.hasOwn(User, Symbol.for('Symbol.metadata'))).toBe(true);
  });
});
