import 'reflect-metadata';
import {
  Exclude,
  Expose,
  Transform,
  TransformInstanceToInstance,
  TransformInstanceToPlain,
  TransformPlainToInstance,
  Type,
} from '../../src/index';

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

  it.each([
    ['TransformPlainToInstance', () => TransformPlainToInstance(Object)],
    ['TransformInstanceToPlain', TransformInstanceToPlain],
    ['TransformInstanceToInstance', TransformInstanceToInstance],
  ])('reject @%s() on fields and on setters', (name, decorate) => {
    const message = `@${name}() can decorate methods and getters only.`;
    expect(() => {
      class User {
        @(decorate() as unknown as PropertyDecorator)
        name = '';
      }
      return User;
    }).toThrow(message);

    expect(() => {
      class User {
        names: string[] = [];

        @(decorate() as MethodDecorator)
        set name(value: string) {
          this.names.push(value);
        }
      }
      return User;
    }).toThrow(message);
  });
});

it('@Type() and @Transform() refuse a class', () => {
  class User {}

  expect(() => {
    (Transform(({ value }) => value) as ClassDecorator)(User);
  }).toThrow(new TypeError('@Transform() cannot decorate a class: give it to its properties.'));
  expect(() => {
    (Type(() => String) as ClassDecorator)(User);
  }).toThrow(new TypeError('@Type() cannot decorate a class: give it to its properties.'));
});
