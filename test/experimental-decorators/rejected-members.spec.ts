import 'reflect-metadata';
import { Exclude, Expose, Transform, Type } from '../../src/index';

describe('experimentalDecorators on members that are not transformed', () => {
  it('reject static members', () => {
    expect(() => {
      class User {
        @Expose()
        static count = 0;
      }
      return User;
    }).toThrow('@Expose() cannot decorate the static member count: only public instance properties are transformed.');

    expect(() => {
      class User {
        @Type(() => String)
        static label: string;
      }
      return User;
    }).toThrow('@Type() cannot decorate the static member label');
  });

  it('reject symbol-named members', () => {
    const key = Symbol('key');
    expect(() => {
      class User {
        @Exclude()
        [key] = 1;
      }
      return User;
    }).toThrow('@Exclude() cannot decorate the symbol-named member Symbol(key)');

    expect(() => {
      class User {
        @Transform(({ value }) => value)
        [key] = 1;
      }
      return User;
    }).toThrow('@Transform() cannot decorate the symbol-named member Symbol(key)');
  });
});
