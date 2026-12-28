# @kken94/class-transformer

[![CI](https://github.com/kKen94/class-transformer/actions/workflows/continuous-integration-workflow.yml/badge.svg)](https://github.com/kKen94/class-transformer/actions/workflows/continuous-integration-workflow.yml)
[![npm version](https://img.shields.io/npm/v/@kken94/class-transformer)](https://www.npmjs.com/package/@kken94/class-transformer)

Turns plain objects into instances of your classes and back, with decorators that say what is hidden, renamed or
converted.

```typescript
import { Exclude, instanceToPlain, plainToInstance, Type } from '@kken94/class-transformer';

class User {
  name!: string;

  @Type(() => Date)
  birthday!: Date;

  @Exclude({ toPlainOnly: true })
  password!: string;

  greet() {
    return `Hello, ${this.name}`;
  }
}

const body = JSON.parse('{ "name": "Ada", "birthday": "1815-12-10T00:00:00Z", "password": "secret" }') as object;

const user = plainToInstance(User, body);
user.greet(); // 'Hello, Ada'
user.birthday.getUTCFullYear(); // 1815
plainToInstance(User, [body]); // an array gives an array of users

JSON.stringify(instanceToPlain(user)); // {"name":"Ada","birthday":"1815-12-10T00:00:00.000Z"}
```

It is a maintained fork of [class-transformer](https://github.com/typestack/class-transformer), with its decorators.

## Why this fork

The same code, with each package:

| When you                                                      | class-transformer 0.5.1                  | This package, 2.0                              |
| ------------------------------------------------------------- | ---------------------------------------- | ---------------------------------------------- |
| extend a class that has `@Exclude()`                          | the subclass sends its `password`        | the subclass hides it too                      |
| make a DTO without `password` from a Mongoose document        | the password goes out inside `_doc`      | it stays out                                   |
| write an `ObjectId`                                           | `{ "i0": 6680768, "i1": 12632256, ... }` | `"65f0c0c0c0c0c0c0c0c0c0c0"`                   |
| read `'false'` with `@Type(() => Boolean)`                    | `true`                                   | `false`; what holds no boolean stays as it is  |
| leave a property with `@Expose()` and a default out of a body | `undefined`                              | the default                                    |
| receive a discriminator that names no class                   | an instance of the base class            | a `DiscriminatorError` with the accepted names |
| receive 30 kB of JSON nested 5,000 levels deep                | the call stack overflows                 | a `MaxDepthExceededError`, at 64 levels        |
| use standard decorators, without `experimentalDecorators`     | the compiler refuses them                | they work, and `experimentalDecorators` too    |

Measured on 23 December 2026 with class-transformer 0.5.1 (22 November 2021), Mongoose 9.13, bson 7.4 and Node.js 24.

## Install

```bash
npm install @kken94/class-transformer
```

Then set one of these in `tsconfig.json`:

- With NestJS, TypeORM or routing-controllers, `"experimentalDecorators": true` and `"emitDecoratorMetadata": true`.
- Otherwise `"target": "es2022"`, for the standard decorators of TypeScript. With `esnext`, which `tsc --init` writes,
  Node.js stops at the first decorator with a `SyntaxError`.

Give every `@Type` a function, such as `@Type(() => Photo)`, and this package does not need reflect-metadata.
[Setup][setup] has the settings of esbuild, swc, Vite, Vitest and Jest.

## Nested objects

TypeScript does not keep types when the code runs, so `@Type` names the class of a nested object, or of the items of an
array:

```typescript
import { plainToInstance, Type } from '@kken94/class-transformer';

class Photo {
  filename!: string;
}

class Album {
  name!: string;

  @Type(() => Photo)
  photos!: Photo[];
}

const album = plainToInstance(Album, { name: 'Rome', photos: [{ filename: 'forum.jpg' }] });
// album.photos[0] is a Photo
```

[Nested objects][nested-objects] covers Sets, Maps, records and generic classes too.

## Hide and rename properties

`@Exclude()` leaves a property out, and `@Expose()` renames it or adds a getter. Both take `toPlainOnly` and
`toClassOnly`, for one direction:

```typescript
import { Exclude, Expose, instanceToPlain } from '@kken94/class-transformer';

class Customer {
  @Expose({ name: 'customer_id' })
  id = 7;

  firstName = 'Ada';

  @Exclude()
  password = 'secret';

  @Expose()
  get greeting() {
    return `Hello, ${this.firstName}`;
  }
}

const plain = instanceToPlain(new Customer());
// { customer_id: 7, firstName: 'Ada', greeting: 'Hello, Ada' }
```

To hide everything but what you expose, put `@Exclude()` on the class. `plainToInstance` copies the properties that the
class does not know too. The option `excludeExtraneousValues: true` keeps only those with `@Expose()`, so that a client
cannot add an `isAdmin` to its body. [Names and visibility][names-and-visibility] has both, snake_case for every
property, versions and conditions.

## Dates, numbers and long ids

`@Type` with `Date`, `Number`, `Boolean`, `BigInt`, `String`, `URL` or `Buffer` converts a value that holds one without
doubt. It leaves any other as it is, for the validation to reject:

```typescript
import { plainToInstance, Type } from '@kken94/class-transformer';

class Payment {
  @Type(() => BigInt)
  id!: bigint;
  @Type(() => Number)
  amount!: number;
  @Type(() => Date)
  paidAt!: Date;
}

const query = { id: '9007199254740993123', amount: 'ten', paidAt: '2026-12-16T10:00:00Z' };
const payment = plainToInstance(Payment, query);
// Payment { id: 9007199254740993123n, amount: 'ten', paidAt: 2026-12-16T10:00:00.000Z }
```

A date needs its time and its offset. [Values][values] has the rules, defaults, `null` and the values of other
libraries.

## Change a value

`@Transform` runs a function of yours:

```typescript
import { plainToInstance, Transform } from '@kken94/class-transformer';

class Contact {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value), { toClassOnly: true })
  email!: string;
}

const contact = plainToInstance(Contact, { email: ' Ada@Example.com ' }); // Contact { email: 'ada@example.com' }
```

[Transforms][transforms] shows how to share one, give it the user of the request, and wait for promises.

## Different properties for different users

Groups choose what each transformation exposes. [Names and visibility][names-and-visibility] has their rules.

```typescript
import { Expose, instanceToPlain } from '@kken94/class-transformer';

class Employee {
  name = 'Ada';

  @Expose({ groups: ['admin'] })
  salary = 5000;
}

const forEveryone = instanceToPlain(new Employee()); // { name: 'Ada' }
const forAdmins = instanceToPlain(new Employee(), { groups: ['admin'] }); // { name: 'Ada', salary: 5000 }
```

## One of several classes

`@Discriminator` says which property names the class:

```typescript
import { Discriminator, plainToInstance } from '@kken94/class-transformer';

@Discriminator({
  property: 'kind',
  subTypes: () => [
    { value: Circle, name: 'circle' },
    { value: Square, name: 'square' },
  ],
})
abstract class Shape {}

class Circle extends Shape {
  radius!: number;
}

class Square extends Shape {
  side!: number;
}

const shape = plainToInstance(Shape, { kind: 'circle', radius: 2 }); // Circle { radius: 2 }
```

An unknown `kind` throws a `DiscriminatorError`. [Nested objects][nested-objects] has the options.

## With NestJS

The `ValidationPipe` and the `ClassSerializerInterceptor` load the package named `class-transformer`, unless you give
them another with [an option of NestJS][nest-options]. Tried with NestJS 12:

```typescript
import { ClassSerializerInterceptor, type INestApplication, ValidationPipe } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { instanceToPlain, plainToInstance } from '@kken94/class-transformer';
import { validate } from '@kken94/class-validator';

const transformerPackage = { plainToInstance, classToPlain: instanceToPlain };

export function useTransformer(app: INestApplication): void {
  app.useGlobalPipes(new ValidationPipe({ transform: true, transformerPackage, validatorPackage: { validate } }));
  app.useGlobalInterceptors(new ClassSerializerInterceptor(app.get(Reflector), { transformerPackage }));
}
```

- `@kken94/class-validator` is a package of its own. With the original class-validator, leave `validatorPackage` out.
- NestJS's mapped types, such as `PartialType`, silently lose these decorators: [what to use instead][mapped-types].
- A body that names an unknown class, or is too deep, throws a `TransformationError`: [this pipe][nestjs] answers 400.

## With the other two packages

- [`@kken94/class-validator`](https://github.com/kKen94/class-validator) validates what `plainToInstance` makes, by the
  rules of its class: `await validate(plainToInstance(User, body))` gives a list of errors, empty for a right body. It
  describes the same classes as JSON Schemas.
- [`@kken94/routing-controllers`](https://github.com/kKen94/routing-controllers) does both for each request of an
  Express or Koa server.

Use the three at the same major version. The original routing-controllers does not see the decorators of this package.

## Guides

| Guide                                        | What it answers                                                                             |
| -------------------------------------------- | ------------------------------------------------------------------------------------------- |
| [Setup][setup]                               | Which settings do my compiler and my test runner need?                                      |
| [Nested objects][nested-objects]             | How do I get the right class for nested objects, lists, Maps and generic classes?           |
| [Names and visibility][names-and-visibility] | How do I hide, rename or choose properties, for a user, a version or a direction?           |
| [Values][values]                             | What becomes of dates, numbers, defaults, `null`, and an `ObjectId`?                        |
| [Transforms][transforms]                     | How do I change a value, pass a context, call methods or wait for promises?                 |
| [Options][options]                           | Which options are there, for constructors with arguments, circular references or deep data? |
| [Metadata][metadata]                         | How does my library read what the decorators say?                                           |
| [Recipes][recipes]                           | How do I send a MongoDB document, handle a PATCH, answer 400, or read an API in Angular?    |

## Migrating

- [From class-transformer 0.5](https://github.com/kKen94/class-transformer/blob/main/MIGRATION.md#from-05): change the
  imports, then look at a short list of changes that give no error.
- [From 1.x](https://github.com/kKen94/class-transformer/blob/main/MIGRATION.md#from-1x) of this package.

The [changelog](https://github.com/kKen94/class-transformer/blob/main/CHANGELOG.md) lists the changes of each version.

## Requirements and stability

Node.js 22.12 or later, or a browser through a bundler, and TypeScript 5.2 or later. The package has no dependencies,
and an ESM and a CommonJS build.

It follows [Semantic Versioning](https://semver.org/). Removing or changing what these documents describe, breaking code
that compiled, or raising a requirement comes only in a major version. A fix that makes the library do what its
documents say comes in a patch.

## Contributing

[CONTRIBUTING.md](https://github.com/kKen94/class-transformer/blob/main/CONTRIBUTING.md) has the steps. Report a
vulnerability privately, as [SECURITY.md](https://github.com/kKen94/class-transformer/blob/main/SECURITY.md) says.

## Credits and licence

The original work is by the
[TypeStack contributors](https://github.com/typestack/class-transformer/graphs/contributors). Released under the
[MIT License](https://github.com/kKen94/class-transformer/blob/main/LICENSE).

[setup]: https://github.com/kKen94/class-transformer/blob/main/docs/setup.md
[mapped-types]: https://github.com/kKen94/class-transformer/blob/main/docs/setup.md#the-mapped-types-of-nestjs
[nested-objects]: https://github.com/kKen94/class-transformer/blob/main/docs/nested-objects.md
[names-and-visibility]: https://github.com/kKen94/class-transformer/blob/main/docs/names-and-visibility.md
[values]: https://github.com/kKen94/class-transformer/blob/main/docs/values.md
[transforms]: https://github.com/kKen94/class-transformer/blob/main/docs/transforms.md
[options]: https://github.com/kKen94/class-transformer/blob/main/docs/options.md
[metadata]: https://github.com/kKen94/class-transformer/blob/main/docs/metadata.md
[recipes]: https://github.com/kKen94/class-transformer/blob/main/docs/recipes.md
[nestjs]: https://github.com/kKen94/class-validator/blob/main/docs/nestjs.md
[nest-options]: https://docs.nestjs.com/application/validation#using-the-built-in-validationpipe
