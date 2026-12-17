import { Expose, plainToInstance, Transform, Type } from '../../src';

describe('expose default values', () => {
  class User {
    @Expose({ name: 'AGE' })
    @Transform(({ value }) => parseInt(value as string, 10))
    age: number;

    @Expose({ name: 'AGE_WITH_DEFAULT' })
    @Transform(({ value }) => parseInt(value as string, 10))
    ageWithDefault?: number = 18;

    @Expose({ name: 'FIRST_NAME' })
    firstName: string;

    @Expose({ name: 'FIRST_NAME_WITH_DEFAULT' })
    firstNameWithDefault?: string = 'default first name';

    @Transform(({ value }) => !!value)
    admin: boolean;

    @Transform(({ value }) => !!value)
    adminWithDefault?: boolean = false;

    lastName: string;

    lastNameWithDefault?: string = 'default last name';
  }

  it('should set default value if nothing provided', () => {
    const fromPlainUser = {};
    const transformedUser = plainToInstance(User, fromPlainUser, { exposeDefaultValues: true });

    expect(transformedUser).toBeInstanceOf(User);
    expect(transformedUser).toEqual({
      age: NaN,
      ageWithDefault: 18,
      firstName: undefined,
      firstNameWithDefault: 'default first name',
      adminWithDefault: false,
      lastNameWithDefault: 'default last name',
    });
  });

  it('should take exposed values and ignore defaults', () => {
    const fromPlainUser = {};
    const transformedUser = plainToInstance(User, fromPlainUser);

    expect(transformedUser).toBeInstanceOf(User);
    expect(transformedUser).toEqual({
      age: NaN,
      ageWithDefault: NaN,
      firstName: undefined,
      firstNameWithDefault: undefined,
      adminWithDefault: false,
      lastNameWithDefault: 'default last name',
    });
  });

  // The custom transformations receive the default value as they receive a value of the plain object
  // (typestack/class-transformer#1330).
  describe('with custom transformations', () => {
    class Settings {
      @Expose()
      @Transform(({ value }) => [value])
      theme: string | string[] = 'light';

      @Expose()
      @Transform(({ value }) => [value])
      locale: string | string[];

      @Expose()
      @Type(() => Number)
      @Transform(({ value }) => (value as number) * 2)
      pageSize: number = 10;
    }

    it('run on the default value with exposeDefaultValues', () => {
      expect(plainToInstance(Settings, {}, { exposeDefaultValues: true })).toEqual({
        theme: ['light'],
        locale: [undefined],
        pageSize: 20,
      });
    });

    it('run on undefined without exposeDefaultValues', () => {
      expect(plainToInstance(Settings, {})).toEqual({ theme: [undefined], locale: [undefined], pageSize: NaN });
    });

    it('run on the value of the plain object when it has one', () => {
      const plain = { theme: 'dark', locale: 'it', pageSize: '5' };

      expect(plainToInstance(Settings, plain, { exposeDefaultValues: true })).toEqual({
        theme: ['dark'],
        locale: ['it'],
        pageSize: 10,
      });
    });
  });
});
