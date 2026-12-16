# class-transformer

[![CI](https://github.com/kKen94/class-transformer/actions/workflows/continuous-integration-workflow.yml/badge.svg)](https://github.com/kKen94/class-transformer/actions/workflows/continuous-integration-workflow.yml)
[![npm version](https://img.shields.io/npm/v/@kken94/class-transformer)](https://www.npmjs.com/package/@kken94/class-transformer)

Transform plain objects into instances of your classes and back, with decorators that choose what is exposed,
renamed, converted or left out.

> This is a maintained fork of [typestack/class-transformer](https://github.com/typestack/class-transformer), whose
> last release is 0.5.1 (2021). Version 1.0.0 brings it to current TypeScript and Node.js: standard decorators, ESM
> and CommonJS builds, and the removal of the APIs deprecated in 0.5. See the [changelog](https://github.com/kKen94/class-transformer/blob/main/CHANGELOG.md) for the
> changes and how to migrate from 0.5.
>
> It is published on npm as [`@kken94/class-transformer`](https://www.npmjs.com/package/@kken94/class-transformer).
> The original work is by the [TypeStack contributors](https://github.com/typestack/class-transformer/graphs/contributors).

## Table of contents

- [What is class-transformer](#what-is-class-transformer)
- [Installation](#installation)
  - [Requirements](#requirements)
  - [Standard decorators and experimentalDecorators](#standard-decorators-and-experimentaldecorators)
  - [Class fields](#class-fields)
- [Methods](#methods)
  - [plainToInstance](#plaintoinstance)
  - [instanceToPlain](#instancetoplain)
  - [instanceToInstance](#instancetoinstance)
  - [ClassTransformer](#classtransformer)
- [Enforcing type-safe instances](#enforcing-type-safe-instances)
- [Working with nested objects](#working-with-nested-objects)
  - [Providing more than one type option](#providing-more-than-one-type-option)
- [Exposing getters and method return values](#exposing-getters-and-method-return-values)
- [Exposing properties with different names](#exposing-properties-with-different-names)
- [Skipping specific properties](#skipping-specific-properties)
- [Skipping properties in one direction](#skipping-properties-in-one-direction)
- [Skipping all properties of the class](#skipping-all-properties-of-the-class)
- [Skipping private properties, or some prefixed properties](#skipping-private-properties-or-some-prefixed-properties)
- [Using groups to control exposed properties](#using-groups-to-control-exposed-properties)
- [Using versioning to control exposed and excluded properties](#using-versioning-to-control-exposed-and-excluded-properties)
- [Converting date strings into Date objects](#converting-date-strings-into-date-objects)
- [Working with arrays, Sets and Maps](#working-with-arrays-sets-and-maps)
- [Additional data transformation](#additional-data-transformation)
- [Transforming what methods return](#transforming-what-methods-return)
- [Working with generics](#working-with-generics)
- [Implicit type conversion](#implicit-type-conversion)
- [Circular references](#circular-references)
- [The metadata storage](#the-metadata-storage)
- [Options](#options)
- [Development](#development)
- [Release notes](#release-notes)

## What is class-transformer

In JavaScript there are two kinds of objects:

- plain (literal) objects, such as the ones `JSON.parse` returns;
- class (constructor) objects, instances of classes with their own constructor, properties and methods.

Say you load a list of users from an API:

```json
[
  { "id": 1, "firstName": "Johny", "lastName": "Cage", "age": 27 },
  { "id": 2, "firstName": "Ismoil", "lastName": "Somoni", "age": 50 }
]
```

and you have a `User` class:

```typescript
export class User {
  id: number;
  firstName: string;
  lastName: string;
  age: number;

  getName() {
    return `${this.firstName} ${this.lastName}`;
  }

  isAdult() {
    return this.age >= 18;
  }
}
```

Typing the response as `User[]` does not make its elements users: they are plain objects, and `users[0].getName()`
fails. class-transformer creates the instances for you, nested objects included:

```typescript
import { plainToInstance } from '@kken94/class-transformer';

const response = await fetch('/api/users');
const users = plainToInstance(User, (await response.json()) as unknown[]);
// each element of users is a User: users[0].getName() works
```

The decorators also control what your models expose, which makes the library useful for the models of an API.

## Installation

```bash
npm install @kken94/class-transformer
```

Coming from class-transformer 0.5, change your imports from `class-transformer` to `@kken94/class-transformer`: the
[migration guide](https://github.com/kKen94/class-transformer/blob/main/CHANGELOG.md#migrating-from-05) lists the other changes.

Libraries built on the original package, such as routing-controllers 0.11 and class-validator-jsonschema 5, depend on
it by name: npm installs it next to this one, and the two packages keep their metadata apart. Do not use those libraries
together with this package.

### Requirements

- Node.js 22.12 or later, or a browser through a bundler. The code targets ES2022.
- TypeScript 5.2 or later, for the type declarations.

The package has an ESM build for `import` and a CommonJS build for `require`. Both keep their metadata in one store,
so classes decorated through one build are known to the other.

### Standard decorators and experimentalDecorators

TypeScript has two implementations of decorators, and class-transformer works with both:

- **Standard decorators**, the default since TypeScript 5.0, need no setting. class-transformer needs TypeScript 5.2
  or later, which gives decorators their metadata.
- **`experimentalDecorators`**, the earlier implementation, is turned on with `"experimentalDecorators": true` in
  `tsconfig.json`. Frameworks such as NestJS and routing-controllers use it.

Every decorator works in both, with these differences:

| Feature                                | Standard decorators     | `experimentalDecorators`                                            |
| -------------------------------------- | ----------------------- | ------------------------------------------------------------------- |
| `@Type()` without a type function      | not available           | with `emitDecoratorMetadata` and reflect-metadata                   |
| `enableImplicitConversion`             | no effect               | with `emitDecoratorMetadata` and reflect-metadata                   |
| `Set`, `Map` and subclasses of `Array` | the `collection` option | the `collection` option, or the declared type with reflect-metadata |

reflect-metadata is needed only for the features in the right column that name it. To use them, install it and import
it once, before the decorated classes are loaded:

```bash
npm install reflect-metadata
```

```typescript
import 'reflect-metadata';
```

With `emitDecoratorMetadata` and without reflect-metadata, `@Type()` without a type function throws an error when the
class is defined: give it a type function, such as `@Type(() => Photo)`.

The decorators apply to public instance members. Decorating a `#private` member, a `static` member or a member named
with a symbol throws an error when the class is defined.

### Class fields

From target ES2022, TypeScript compiles class fields with `useDefineForClassFields`: every field of a new instance is
an own property, `undefined` until it gets a value. `plainToInstance` creates instances with `new`, so a field that the
plain object lacks is still an own property, holding `undefined` or its initializer. `JSON.stringify` leaves out
`undefined` values.

## Methods

### plainToInstance

Transforms a plain object into an instance of a class, or an array of plain objects into an array of instances.

```typescript
import { plainToInstance } from '@kken94/class-transformer';

const user = plainToInstance(User, userJson);
const users = plainToInstance(User, usersJson);
```

A field that the plain object lacks keeps its initializer, unless the transformation sets it: an exposed property
missing from the plain object, or one whose plain value is `undefined`, becomes `undefined`. The
`exposeDefaultValues` option keeps the initializer in those cases too:

```typescript
import { Expose, plainToInstance } from '@kken94/class-transformer';

class User {
  @Expose()
  role = 'user';
}

plainToInstance(User, {}).role; // undefined
plainToInstance(User, {}, { exposeDefaultValues: true }).role; // 'user'
```

### instanceToPlain

Transforms an instance into a plain object, ready for `JSON.stringify`.

```typescript
import { instanceToPlain } from '@kken94/class-transformer';

const plainPhoto = instanceToPlain(photo);
const json = JSON.stringify(instanceToPlain(photo));
```

### instanceToInstance

Transforms an instance into a new instance of its class: a deep copy that applies the decorators.

```typescript
import { instanceToInstance } from '@kken94/class-transformer';

const copy = instanceToInstance(photo);
```

Use the `ignoreDecorators` option to copy every property, whatever `@Expose` and `@Exclude` say.

### ClassTransformer

The `ClassTransformer` class has the three methods above, for code that receives it as a service:

```typescript
import { ClassTransformer } from '@kken94/class-transformer';

const transformer = new ClassTransformer();
const user = transformer.plainToInstance(User, userJson);
```

## Enforcing type-safe instances

By default `plainToInstance` sets _all_ properties of the plain object, even those the class does not declare:

```typescript
import { plainToInstance } from '@kken94/class-transformer';

class User {
  id: number;
  firstName: string;
  lastName: string;
}

const fromPlainUser = {
  unknownProp: 'hello there',
  firstName: 'Umed',
  lastName: 'Khudoiberdiev',
};

console.log(plainToInstance(User, fromPlainUser));

// User {
//   unknownProp: 'hello there',
//   firstName: 'Umed',
//   lastName: 'Khudoiberdiev',
// }
```

To keep only the properties you declare, expose them all and use the `excludeExtraneousValues` option:

```typescript
import { Expose, plainToInstance } from '@kken94/class-transformer';

class User {
  @Expose() id: number;
  @Expose() firstName: string;
  @Expose() lastName: string;
}

console.log(plainToInstance(User, fromPlainUser, { excludeExtraneousValues: true }));

// User {
//   id: undefined,
//   firstName: 'Umed',
//   lastName: 'Khudoiberdiev'
// }
```

## Working with nested objects

To transform nested objects, the library must know their class. TypeScript does not keep types at runtime, so you give
the class of each nested property with the `@Type` decorator:

```typescript
import { Type, plainToInstance } from '@kken94/class-transformer';

export class Photo {
  id: number;
  filename: string;
}

export class Album {
  id: number;
  name: string;

  @Type(() => Photo)
  photos: Photo[];
}

const album = plainToInstance(Album, albumJson);
// album is an Album, and each element of album.photos is a Photo
```

### Providing more than one type option

When a nested object can be of several classes, give `@Type` a discriminator: the `property` that holds the name of
the subtype, and the `subTypes`, each with the class as `value` and its `name`. The transformation removes the
discriminator property, unless you set `keepDiscriminatorProperty: true`.

```json
{
  "id": 1,
  "name": "foo",
  "topPhoto": { "id": 9, "filename": "cool_whale.jpg", "depth": 1245, "__type": "underwater" }
}
```

```typescript
import { Type, plainToInstance } from '@kken94/class-transformer';

export abstract class Photo {
  id: number;
  filename: string;
}

export class Landscape extends Photo {
  panorama: boolean;
}

export class Portrait extends Photo {
  person: string;
}

export class UnderWater extends Photo {
  depth: number;
}

export class Album {
  id: number;
  name: string;

  @Type(() => Photo, {
    discriminator: {
      property: '__type',
      subTypes: [
        { value: Landscape, name: 'landscape' },
        { value: Portrait, name: 'portrait' },
        { value: UnderWater, name: 'underwater' },
      ],
    },
  })
  topPhoto: Landscape | Portrait | UnderWater;
}

const album = plainToInstance(Album, albumJson);
// album.topPhoto is an UnderWater, without the __type property
```

The same works for arrays of mixed subtypes. `instanceToPlain` writes the discriminator property back, and throws an
error for an instance whose class is not among the subtypes.

## Exposing getters and method return values

Give `@Expose()` to the getters and methods whose result the plain object should have:

```typescript
import { Expose } from '@kken94/class-transformer';

export class User {
  id: number;
  firstName: string;
  lastName: string;
  password: string;

  @Expose()
  get name() {
    return `${this.firstName} ${this.lastName}`;
  }

  @Expose()
  getFullName() {
    return `${this.firstName} ${this.lastName}`;
  }
}
```

An `accessor` field is a getter and a setter on the prototype, so it also needs `@Expose()` to be in plain objects.

## Exposing properties with different names

To expose a property with another name, give the name to `@Expose`:

```typescript
import { Expose } from '@kken94/class-transformer';

export class User {
  @Expose({ name: 'uid' })
  id: number;

  firstName: string;

  lastName: string;

  @Expose({ name: 'secretKey' })
  password: string;

  @Expose({ name: 'fullName' })
  getFullName() {
    return `${this.firstName} ${this.lastName}`;
  }
}
```

## Skipping specific properties

To leave a property out of the transformation, use `@Exclude`:

```typescript
import { Exclude } from '@kken94/class-transformer';

export class User {
  id: number;

  email: string;

  @Exclude()
  password: string;
}
```

## Skipping properties in one direction

The `toClassOnly` and `toPlainOnly` options limit a decorator to one direction:

```typescript
import { Exclude } from '@kken94/class-transformer';

export class User {
  id: number;

  email: string;

  @Exclude({ toPlainOnly: true })
  password: string;
}
```

Here `password` is left out only by `instanceToPlain`.

## Skipping all properties of the class

You can exclude the whole class and expose only the properties you need:

```typescript
import { Exclude, Expose } from '@kken94/class-transformer';

@Exclude()
export class User {
  @Expose()
  id: number;

  @Expose()
  email: string;

  password: string;
}
```

Or set the strategy for one transformation, without decorating the class:

```typescript
import { instanceToPlain } from '@kken94/class-transformer';

const plainUser = instanceToPlain(user, { strategy: 'excludeAll' });
```

## Skipping private properties, or some prefixed properties

If you name your private properties with a prefix, such as `_`, the `excludePrefixes` option leaves them out:

```typescript
import { Expose, instanceToPlain } from '@kken94/class-transformer';

export class User {
  id: number;
  private _firstName: string;
  private _lastName: string;
  _password: string;

  setName(firstName: string, lastName: string) {
    this._firstName = firstName;
    this._lastName = lastName;
  }

  @Expose()
  get name() {
    return `${this._firstName} ${this._lastName}`;
  }
}

const user = new User();
user.id = 1;
user.setName('Johny', 'Cage');
user._password = '123';

const plainUser = instanceToPlain(user, { excludePrefixes: ['_'] });
// { id: 1, name: 'Johny Cage' }
```

## Using groups to control exposed properties

Groups choose what each transformation exposes:

```typescript
import { Expose, instanceToPlain } from '@kken94/class-transformer';

export class User {
  id: number;

  name: string;

  @Expose({ groups: ['user', 'admin'] }) // exposed only to the user and admin groups
  email: string;

  @Expose({ groups: ['user'] }) // exposed only to the user group
  password: string;
}

const user1 = instanceToPlain(user, { groups: ['user'] }); // id, name, email and password
const user2 = instanceToPlain(user, { groups: ['admin'] }); // id, name and email
```

## Using versioning to control exposed and excluded properties

For an API with several versions, `since` and `until` choose the versions that expose a property:

```typescript
import { Expose, instanceToPlain } from '@kken94/class-transformer';

export class User {
  id: number;

  name: string;

  @Expose({ since: 0.7, until: 1 }) // exposed from version 0.7, until version 1 excluded
  email: string;

  @Expose({ since: 2.1 }) // exposed from version 2.1
  password: string;
}

const user1 = instanceToPlain(user, { version: 0.5 }); // id and name
const user2 = instanceToPlain(user, { version: 0.7 }); // id, name and email
const user3 = instanceToPlain(user, { version: 1 }); // id and name
const user4 = instanceToPlain(user, { version: 2 }); // id and name
const user5 = instanceToPlain(user, { version: 2.1 }); // id, name and password
```

## Converting date strings into Date objects

To turn a date string into a `Date`, give `Date` to `@Type`:

```typescript
import { Type } from '@kken94/class-transformer';

export class User {
  id: number;

  email: string;

  @Type(() => Date)
  registrationDate: Date;
}
```

`Number`, `String` and `Boolean` convert values the same way.

Binary data needs no `@Type`: a `Buffer`, a typed array such as `Uint8Array`, a `DataView` or an `ArrayBuffer` is
copied and keeps its class, and a `SharedArrayBuffer` is kept as it is. Streams, of Node.js or of the web, are kept as
they are too, since they can be neither copied nor walked.

## Working with arrays, Sets and Maps

For an array, `@Type` gives the class of its elements:

```typescript
import { Type } from '@kken94/class-transformer';

export class Photo {
  id: number;

  name: string;

  @Type(() => Album)
  albums: Album[];
}
```

For a `Set`, a `Map` or a subclass of `Array`, also give the collection with the `collection` option. A `Map` is
built from the keys of the plain object.

```typescript
import { Type } from '@kken94/class-transformer';

export class Skill {
  name: string;
}

export class Weapon {
  name: string;
  range: number;
}

export class AlbumCollection extends Array<Album> {
  // custom array methods
}

export class Player {
  name: string;

  @Type(() => Skill, { collection: Set })
  skills: Set<Skill>;

  @Type(() => Weapon, { collection: Map })
  weapons: Map<string, Weapon>;

  @Type(() => Album, { collection: AlbumCollection })
  albums: AlbumCollection;
}
```

With `experimentalDecorators`, `emitDecoratorMetadata` and reflect-metadata, the library also reads the collection from
the declared type, so `collection` can be left out. `instanceToPlain` turns Sets and arrays into arrays and Maps into
plain objects.

## Additional data transformation

The `@Transform` decorator changes a value with a function of yours:

```typescript
import { Transform } from '@kken94/class-transformer';

export class Photo {
  id: number;

  @Transform(({ value }) => value.trim(), { toClassOnly: true })
  title: string;
}
```

The function receives one object:

| Property  | Description                                                                                                                                               |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `value`   | The value of the property: already converted to the class of `@Type` when transforming to a class, not yet converted when transforming to a plain object. |
| `key`     | The name of the property in the class.                                                                                                                    |
| `obj`     | The source object that holds the property.                                                                                                                |
| `type`    | The direction of the transformation, a value of `TransformationType`.                                                                                     |
| `options` | The options given to the transformation.                                                                                                                  |

With several `@Transform` decorators on a property, they run from the top one to the bottom one, each receiving what
the one above returned. `@Transform` also takes the `groups`, `since`, `until`, `toClassOnly` and `toPlainOnly`
options.

## Transforming what methods return

These decorators transform what a method or a getter returns, and what a returned promise resolves to:

| Decorator                                    | Transforms the result with |
| -------------------------------------------- | -------------------------- |
| `@TransformInstanceToPlain(options?)`        | `instanceToPlain`          |
| `@TransformInstanceToInstance(options?)`     | `instanceToInstance`       |
| `@TransformPlainToInstance(Class, options?)` | `plainToInstance`          |

```typescript
import { Exclude, Expose, TransformInstanceToPlain } from '@kken94/class-transformer';

@Exclude()
class User {
  id: number;

  @Expose()
  firstName: string;

  @Expose()
  lastName: string;

  @Expose({ groups: ['user.email'] })
  email: string;

  password: string;
}

class UserController {
  @TransformInstanceToPlain({ groups: ['user.email'] })
  getUser() {
    const user = new User();
    user.firstName = 'Snir';
    user.lastName = 'Segal';
    user.email = 'snir@example.com';
    user.password = 'imnosuperman';
    return user;
  }
}

const user = new UserController().getUser();
// { firstName: 'Snir', lastName: 'Segal', email: 'snir@example.com' }
```

## Working with generics

TypeScript does not keep type arguments at runtime, so `@Type` cannot read the `T` of a generic class. A function that
makes a class for each element type works instead:

```typescript
import { plainToInstance, Type, type ClassConstructor } from '@kken94/class-transformer';

function pageOf<T>(itemType: ClassConstructor<T>) {
  class Page {
    total: number;

    @Type(() => itemType)
    items: T[];
  }
  return Page;
}

const UserPage = pageOf(User);
const page = plainToInstance(UserPage, { total: 1, items: [{ name: 'Umed' }] });
// each element of page.items is a User
```

Make each class once, at module level, and reuse it: the metadata storage keeps every decorated class.

## Implicit type conversion

> **Note:** if you use class-validator together with class-transformer, you probably do not want this option.

The `enableImplicitConversion` option converts values to the types TypeScript declares for the decorated properties.
It needs `experimentalDecorators`, `emitDecoratorMetadata` and reflect-metadata, and has no effect with standard
decorators.

```typescript
import { Expose, plainToInstance } from '@kken94/class-transformer';

class MyPayload {
  @Expose()
  prop: string;
}

const result1 = plainToInstance(MyPayload, { prop: 1234 }, { enableImplicitConversion: true });
const result2 = plainToInstance(MyPayload, { prop: 1234 }, { enableImplicitConversion: false });

// result1 is { prop: '1234' }: the value became a string
// result2 is { prop: 1234 }: the default
```

## Circular references

By default the library does not look for circular references: an object that refers to itself, directly or through
other objects, makes the transformation fail with a `RangeError`.

With the `enableCircularCheck` option, a property that refers to an object being transformed is left out.
`instanceToInstance` keeps it instead, pointing to the original object. The check has a cost, so turn it on only for
data that can have cycles.

## The metadata storage

The decorators keep their metadata in `defaultMetadataStorage`, exported from the package root. Libraries that build on
the decorators read it through `findTypeMetadata`, `findExcludeMetadata`, `getExposedMetadatas` and
`getExcludedMetadatas`, which the tests keep stable:

```typescript
import { defaultMetadataStorage } from '@kken94/class-transformer';

// the @Type() of Album.photos, or undefined when the property has none
const photos = defaultMetadataStorage.findTypeMetadata(Album, 'photos');
```

## Options

The transformation functions take these options:

| Option                     | Default       | Description                                                                                             |
| -------------------------- | ------------- | ------------------------------------------------------------------------------------------------------- |
| `strategy`                 | `'exposeAll'` | `'excludeAll'` transforms only the properties with `@Expose`.                                           |
| `excludeExtraneousValues`  | `false`       | Keeps only the properties with `@Expose`, in both directions.                                           |
| `groups`                   | none          | The groups of the transformation, matched against the `groups` of the decorators.                       |
| `version`                  | none          | The version of the transformation, matched against the `since` and `until` of the decorators.           |
| `excludePrefixes`          | none          | Leaves out the properties whose name starts with one of these prefixes.                                 |
| `ignoreDecorators`         | `false`       | Ignores `@Expose` and `@Exclude`.                                                                       |
| `targetMaps`               | none          | Gives the class of nested properties without `@Type`, for classes you cannot decorate.                  |
| `enableCircularCheck`      | `false`       | Leaves out the properties that refer to an object being transformed.                                    |
| `enableImplicitConversion` | `false`       | Converts values to the declared types; see [Implicit type conversion](#implicit-type-conversion).       |
| `exposeDefaultValues`      | `false`       | When transforming to a class, keeps the initializer of a property instead of setting it to `undefined`. |
| `exposeUnsetFields`        | `true`        | Keeps the properties whose value is `undefined` in the result.                                          |

## Development

Development needs Node.js `^22.22.1 || >=24`, because lint-staged 17 needs Node.js 22.22.1 or later and ESLint 10 does
not support Node.js 23. The range is declared in `devEngines`, so npm 11 stops `npm ci` and `npm run` on another
version; `.nvmrc` names the version used day to day.

TypeScript is pinned to `~6.0.3`, because typescript-eslint 8 supports TypeScript below 6.1 and ts-jest 29 below 7.

```bash
npm ci
npm run verify
```

`npm run verify` runs every check of the CI: Prettier, ESLint, the type checks, the tests with their coverage floors,
the build, and the package checks of publint and Are the Types Wrong. The tests in `test/functional` run twice, with
standard decorators and with `experimentalDecorators`; `test/standard-decorators` and `test/experimental-decorators`
hold the tests of one implementation only.

## Release notes

See the [changelog](https://github.com/kKen94/class-transformer/blob/main/CHANGELOG.md).
