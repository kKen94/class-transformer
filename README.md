# class-transformer

[![CI](https://github.com/kKen94/class-transformer/actions/workflows/continuous-integration-workflow.yml/badge.svg)](https://github.com/kKen94/class-transformer/actions/workflows/continuous-integration-workflow.yml)
[![npm version](https://img.shields.io/npm/v/@kken94/class-transformer)](https://www.npmjs.com/package/@kken94/class-transformer)

Transform plain objects into instances of your classes and back, with decorators that choose what is exposed, renamed,
converted or left out.

> This is a maintained fork of [typestack/class-transformer](https://github.com/typestack/class-transformer), whose last
> release is 0.5.1 (2021). Version 1.0.0 brings it to current TypeScript and Node.js: standard decorators, ESM and
> CommonJS builds, and the removal of the APIs deprecated in 0.5. See the
> [changelog](https://github.com/kKen94/class-transformer/blob/main/CHANGELOG.md) for the changes and how to migrate
> from 0.5.
>
> It is published on npm as [`@kken94/class-transformer`](https://www.npmjs.com/package/@kken94/class-transformer). The
> original work is by the [TypeStack contributors](https://github.com/typestack/class-transformer/graphs/contributors).

## Table of contents

- [What is class-transformer](#what-is-class-transformer)
- [Installation](#installation)
  - [Requirements](#requirements)
  - [Standard decorators and experimentalDecorators](#standard-decorators-and-experimentaldecorators)
  - [Class fields](#class-fields)
  - [Compilers and runtimes](#compilers-and-runtimes)
- [Methods](#methods)
  - [plainToInstance](#plaintoinstance)
  - [instanceToPlain](#instancetoplain)
  - [instanceToInstance](#instancetoinstance)
  - [ClassTransformer](#classtransformer)
  - [Async transformation](#async-transformation)
- [Enforcing type-safe instances](#enforcing-type-safe-instances)
- [Working with nested objects](#working-with-nested-objects)
  - [Providing more than one type option](#providing-more-than-one-type-option)
- [Exposing getters and method return values](#exposing-getters-and-method-return-values)
- [Exposing properties with different names](#exposing-properties-with-different-names)
- [Naming policies](#naming-policies)
- [Skipping specific properties](#skipping-specific-properties)
- [Skipping properties in one direction](#skipping-properties-in-one-direction)
- [Skipping all properties of the class](#skipping-all-properties-of-the-class)
- [Skipping private properties, or some prefixed properties](#skipping-private-properties-or-some-prefixed-properties)
- [Using groups to control exposed properties](#using-groups-to-control-exposed-properties)
- [Using versioning to control exposed and excluded properties](#using-versioning-to-control-exposed-and-excluded-properties)
- [Converting date strings into Date objects](#converting-date-strings-into-date-objects)
- [Working with arrays, Sets, Maps and records](#working-with-arrays-sets-maps-and-records)
- [Additional data transformation](#additional-data-transformation)
- [Transforming what methods return](#transforming-what-methods-return)
- [Working with generics](#working-with-generics)
- [Classes whose constructors need arguments](#classes-whose-constructors-need-arguments)
- [Implicit type conversion](#implicit-type-conversion)
- [Circular references](#circular-references)
- [Limiting the nesting depth](#limiting-the-nesting-depth)
- [The metadata storage](#the-metadata-storage)
  - [Data shared with other libraries](#data-shared-with-other-libraries)
- [Options](#options)
  - [Reading what instanceToPlain wrote](#reading-what-instancetoplain-wrote)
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
  id!: number;
  firstName!: string;
  lastName!: string;
  age!: number;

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
[migration guide](https://github.com/kKen94/class-transformer/blob/main/CHANGELOG.md#migrating-from-05) lists the other
changes.

Libraries built on the original package, such as routing-controllers 0.11 and class-validator-jsonschema 5, depend on it
by name: npm installs it next to this one, and the two packages keep their metadata apart. Do not use those libraries
together with this package: [`@kken94/routing-controllers`](https://github.com/kKen94/routing-controllers) builds on
this one, and [`@kken94/class-validator/json-schema`](https://github.com/kKen94/class-validator#json-schema-and-openapi)
takes the place of class-validator-jsonschema.

### Requirements

- Node.js 22.12 or later, or a browser through a bundler. The code targets ES2022.
- TypeScript 5.2 or later, for the type declarations.

The package has an ESM build for `import` and a CommonJS build for `require`. Both builds, and every other copy of the
library loaded in the process, from version 2.0.0 on, share the metadata of the decorators, so classes decorated through
one are known to the others (see [Data shared with other libraries](#data-shared-with-other-libraries)). Version 1.x
keeps its metadata elsewhere: a class decorated with it throws a `TypeError` that names the class in the transformations
of this version, which would otherwise ignore its `@Exclude()`. Use one version in a program:
`npm ls @kken94/class-transformer` lists the ones that npm installed.

### Standard decorators and experimentalDecorators

TypeScript has two implementations of decorators, and class-transformer works with both:

- **Standard decorators**, the default since TypeScript 5.0, need no setting. class-transformer needs TypeScript 5.2 or
  later, which gives decorators their metadata.
- **`experimentalDecorators`**, the earlier implementation, is turned on with `"experimentalDecorators": true` in
  `tsconfig.json`. Frameworks such as NestJS and routing-controllers use it.

Every decorator works in both, with these differences:

| Feature                                | Standard decorators     | `experimentalDecorators`                                            |
| -------------------------------------- | ----------------------- | ------------------------------------------------------------------- |
| `@Type()` without a type function      | not available           | with `emitDecoratorMetadata` and reflect-metadata                   |
| `enableImplicitConversion`             | no effect               | with `emitDecoratorMetadata` and reflect-metadata                   |
| `Set`, `Map` and subclasses of `Array` | the `collection` option | the `collection` option, or the declared type with reflect-metadata |

reflect-metadata is needed only for the features in the right column that name it. To use them, install it and import it
once, before the decorated classes are loaded:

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

From target ES2022, TypeScript compiles class fields with `useDefineForClassFields`: every field of a new instance is an
own property, `undefined` until it gets a value. `plainToInstance` creates instances with `new`, so a field that the
plain object lacks is still an own property, holding `undefined` or its initializer. `JSON.stringify` leaves out
`undefined` values.

The examples declare their fields with `!`, such as `id!: number`: with `strictPropertyInitialization`, which `strict`
turns on, it tells TypeScript that something other than the constructor sets the field, here the transformation.

### Compilers and runtimes

Decorators run in the JavaScript that a compiler emits for them, and the compilers differ:

- `tsc` compiles both implementations of decorators. swc compiles `experimentalDecorators` with its `legacyDecorator`
  setting, and records the declared types with `decoratorMetadata`, as `emitDecoratorMetadata` does.
- esbuild, and the tools built on it such as tsx, compile `experimentalDecorators` but record no declared types: give a
  type function to every `@Type`, and the `collection` option to Maps, Sets and subclasses of `Array`.
  `enableImplicitConversion` has no effect there.
- The type stripping of Node.js, which runs `.ts` files without compiling them, cannot run decorators: a decorated class
  is a syntax error there.

Standard decorators follow the TC39 proposals for decorators and for decorator metadata, at Stage 2.7 in December 2026:
what TypeScript emits for them may change before they become part of JavaScript.

## Methods

### plainToInstance

Transforms a plain object into an instance of a class, or an array of plain objects into an array of instances.

```typescript
import { plainToInstance } from '@kken94/class-transformer';

const user = plainToInstance(User, userJson);
const users = plainToInstance(User, usersJson);
```

An instance of a class is an object, so `plainToInstance` makes it from an object: given a string, a number or any other
value that is not an object, or an array that holds one, it throws a `TypeError`, and its types accept objects, arrays,
`null` and `undefined` only. `null` and `undefined` come back as they are. A built-in object, such as a `Date`, a `URL`
or a `Uint8Array`, comes back copied, as it would in a property, although the result type names the class: give
`plainToInstance` only the objects that hold the properties. A `Map` given with `Map`, or a `Set` given with `Set`, or
with a subclass of them, comes back as a new instance of that class, made as [`instanceToInstance`](#instancetoinstance)
makes the copies of collections, that holds only the entries or the elements of the value, transformed as those of a
property that holds a `Map` or a `Set`. A value of type `unknown`, such as what `JSON.parse` returns, is narrowed to an
object first:

```typescript
import { plainToInstance } from '@kken94/class-transformer';

const body: unknown = JSON.parse('{ "firstName": "Umed" }');
const fromBody = typeof body === 'object' ? plainToInstance(User, body) : undefined;
```

The built-in classes `String`, `Number`, `Boolean`, `Date`, `URL` and `Buffer`, and the subclasses of `Date` and `URL`,
take values of any type instead, and convert them as `@Type` does (see
[Converting date strings into Date objects](#converting-date-strings-into-date-objects)): a value they cannot convert
comes back as it is, so their result has the type `unknown`:

```typescript
import { plainToInstance } from '@kken94/class-transformer';

const homepage = plainToInstance(URL, 'https://example.com/'); // a URL
const holiday = plainToInstance(Date, '2026-12-25'); // '2026-12-25': a date without a time stays a string
```

A field that the plain object lacks keeps its initializer, unless the transformation sets it: an exposed property
missing from the plain object, or one whose plain value is `undefined`, becomes `undefined`. The `exposeDefaultValues`
option keeps the initializer in those cases too:

```typescript
import { Expose, plainToInstance } from '@kken94/class-transformer';

class User {
  @Expose()
  role = 'user';
}

plainToInstance(User, {}).role; // undefined
plainToInstance(User, {}, { exposeDefaultValues: true }).role; // 'user'
```

The `@Transform` functions of such a property receive the initializer as its value, as they would receive a value of the
plain object.

### instanceToPlain

Transforms an instance into a plain object, ready for `JSON.stringify`. Its type is `Record<string, unknown>`, or an
array of them for an array: the decorators choose its properties when the code runs, so check a value before using it.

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

The collections keep their class too: an array, a `Set` and a `Map` are copied into a new one, and an instance of a
subclass of them into a new instance of that subclass, made as the instances of classes are made: by the
`createInstance` option (see [Classes whose constructors need arguments](#classes-whose-constructors-need-arguments)),
or else by its constructor called without arguments, and then emptied of the elements or entries that the constructor
added. The copy gets the elements or entries of the collection first, transformed as any other value, and then, in
`instanceToInstanceAsync` once they have resolved, the other own properties of an instance of such a subclass, such as
its fields, transformed with the decorators of the subclass as those of any other instance are: a property that they
leave out keeps what the constructor or `createInstance` gave it. The indices of an array are its elements, and its
`length` is none of its properties.

```typescript
import { Exclude, instanceToInstance } from '@kken94/class-transformer';

class Page extends Array<Photo> {
  total = 0;

  @Exclude()
  loadedAt = Date.now();
}

const page = Object.assign(new Page(), { total: 1 });
page.push(photo);
const pageCopy = instanceToInstance(page); // a Page with a copy of photo, total 1, and the loadedAt of its constructor
```

A date and a URL keep their class as well. An instance of a subclass of `Date` or `URL` is copied by the constructor of
its class, called with the time value of the date or the `href` of the URL, never by `createInstance`. The constructor
must keep it: one that takes something else, such as a year, makes the transformation throw a `TypeError` rather than
make a wrong copy. The copy then gets the own properties of the instance, such as the time zone of a date, transformed
with the decorators of its class. They are part of what the instance is, so they keep their names, and only those
decorators leave some out, with the `groups`, `version` and `ignoreDecorators` options: `strategy`,
`excludeExtraneousValues`, `excludePrefixes`, `namingPolicy` and the names and paths of `@Expose` are for the properties
of other objects. `@Type(() => Date)` or `@Type(() => URL)` on the property gives a `Date` or a `URL` without them.

A function that a property holds, such as a comparator, is copied as it is, and never called. Where the constructor
gives the property a function, such as an arrow function bound to the instance, the copy keeps its own.

Use the `ignoreDecorators` option to copy every property, whatever `@Expose` and `@Exclude` say, on the properties and
on the classes.

### ClassTransformer

The `ClassTransformer` class has the three methods above, and the three of the next section, for code that receives it
as a service:

```typescript
import { ClassTransformer } from '@kken94/class-transformer';

const transformer = new ClassTransformer();
const user = transformer.plainToInstance(User, userJson);
```

### Async transformation

`plainToInstanceAsync`, `instanceToPlainAsync` and `instanceToInstanceAsync` take the same arguments as the functions
above, and return a promise of their result. They wait for every promise they meet, held by a value or returned by a
`@Transform` function, and transform what it resolves to with the type of its place: a lazy relation that holds a
promise of a `Photo` becomes a `Photo`. They wait for all of them at once: the result keeps the order of the keys,
whatever the order in which the promises resolve, and the first rejection rejects the call.

```typescript
import { plainToInstanceAsync } from '@kken94/class-transformer';

const album = await plainToInstanceAsync(Album, albumJson, { signal: AbortSignal.timeout(1000) });
```

The `signal` option aborts the work: the promise rejects with the reason of the signal, and `AbortSignal.timeout` sets a
time limit. The `@Transform` functions receive the signal as their `signal`, to stop their own work.

The sync functions cannot wait. They leave a promise as a promise of its value, transformed with the type of its place,
and throw a `TypeError` when a `@Transform` function returns a promise other than the one it received.

## Enforcing type-safe instances

By default `plainToInstance` sets _all_ properties of the plain object, even those the class does not declare:

```typescript
import { plainToInstance } from '@kken94/class-transformer';

class User {
  id!: number;
  firstName!: string;
  lastName!: string;
}

const fromPlainUser = {
  unknownProp: 'hello there',
  firstName: 'Umed',
  lastName: 'Khudoiberdiev',
};

console.log(plainToInstance(User, fromPlainUser));

// User {
//   id: undefined,
//   firstName: 'Umed',
//   lastName: 'Khudoiberdiev',
//   unknownProp: 'hello there'
// }
```

`id` is there, holding `undefined`, since every field is a property of new instances (see
[Class fields](#class-fields)).

To keep only the properties you declare, expose them all and use the `excludeExtraneousValues` option:

```typescript
import { Expose, plainToInstance } from '@kken94/class-transformer';

class User {
  @Expose() id!: number;
  @Expose() firstName!: string;
  @Expose() lastName!: string;
}

console.log(plainToInstance(User, fromPlainUser, { excludeExtraneousValues: true }));

// User {
//   id: undefined,
//   firstName: 'Umed',
//   lastName: 'Khudoiberdiev'
// }
```

With `@Expose()` on the class, or on the ancestor it takes its strategy from, or `strategy: 'exposeAll'` given in the
options, `excludeExtraneousValues` also keeps the properties that the class declares without decorators, and still drops
the others:

```typescript
import { Expose, plainToInstance } from '@kken94/class-transformer';

@Expose()
class User {
  id!: number;
  firstName!: string;
  lastName!: string;
}

console.log(plainToInstance(User, fromPlainUser, { excludeExtraneousValues: true }));

// User { id: undefined, firstName: 'Umed', lastName: 'Khudoiberdiev' }
```

The declared properties are those that a new instance has: its fields (see [Class fields](#class-fields)) and the
properties that its constructor sets. To learn them, `instanceToPlain` makes an instance of each class once per
transformation, never from the instance it transforms: with `createInstance` when the options give it, from an empty
object (see [Classes whose constructors need arguments](#classes-whose-constructors-need-arguments)). Without
`createInstance`, a class whose constructor throws without arguments declares none.

## Working with nested objects

To transform nested objects, the library must know their class. TypeScript does not keep types at runtime, so you give
the class of each nested property with the `@Type` decorator:

```typescript
import { Type, plainToInstance } from '@kken94/class-transformer';

export class Photo {
  id!: number;
  filename!: string;
}

export class Album {
  id!: number;
  name!: string;

  @Type(() => Photo)
  photos!: Photo[];
}

const album = plainToInstance(Album, albumJson);
// album is an Album, and each element of album.photos is a Photo
```

### Providing more than one type option

When a nested object can be of several classes, give `@Type` a discriminator: the `property` that holds the name of the
subtype, and the `subTypes`, each with the class as `value` and its `name`. The instances leave out the discriminator
property, unless you set `keepDiscriminatorProperty: true`. The plain object keeps it: a transformation never changes
the values it is given.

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
  id!: number;
  filename!: string;
}

export class Landscape extends Photo {
  panorama!: boolean;
}

export class Portrait extends Photo {
  person!: string;
}

export class UnderWater extends Photo {
  depth!: number;
}

export class Album {
  id!: number;
  name!: string;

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
  topPhoto!: Landscape | Portrait | UnderWater;
}

const album = plainToInstance(Album, albumJson);
// album.topPhoto is an UnderWater, without the __type property
```

The same works for the elements of arrays and Sets and for the values of Maps and records, each with its own subtype.
`instanceToPlain` writes the discriminator property on the plain objects it makes, never on the instances, and throws an
error for an instance whose class is not among the subtypes.

## Exposing getters and method return values

Give `@Expose()` to the getters and methods whose result the plain object should have:

```typescript
import { Expose } from '@kken94/class-transformer';

export class User {
  id!: number;
  firstName!: string;
  lastName!: string;
  password!: string;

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
  id!: number;

  firstName!: string;

  lastName!: string;

  @Expose({ name: 'secretKey' })
  password!: string;

  @Expose({ name: 'fullName' })
  getFullName() {
    return `${this.firstName} ${this.lastName}`;
  }
}
```

A renamed property keeps the other options of its `@Expose`: `plainToInstance` reads it from the plain object under its
exposed name only, and only within the `groups` and the versions of the decorator. An `@Expose` with `toClassOnly` or
`toPlainOnly` renames the property in that direction only. `instanceToInstance` keeps the names of the class.

A property takes several `@Expose`, such as one for each direction, or one for a group and one for everyone:

```typescript
import { Expose, instanceToPlain, plainToInstance } from '@kken94/class-transformer';

export class User {
  @Expose({ name: 'user_name', toClassOnly: true })
  @Expose({ name: 'userName', toPlainOnly: true })
  name!: string;

  @Expose({ name: 'full_address', groups: ['staff'] })
  @Expose({ name: 'city' })
  address!: string;
}

const user = plainToInstance(User, { user_name: 'Ada', city: 'London' });
const plainUser = instanceToPlain(user); // { userName: 'Ada', city: 'London' }
```

Each transformation uses one of them: among those of its direction, the top one that its groups and its version let
apply. So put the most special one on top: below the one named `city`, which always applies, `full_address` would never
be used. When none of them applies, the property is left out. A subclass that gives the property an `@Expose` replaces
all those of its ancestors for the same direction, and keeps those for the other one.

`plainToInstance` drops a key that is the name of an `@Expose` of its direction that it does not use, such as
`full_address` without the group `staff`: it would otherwise copy the key to the instance, as any key that the class
does not know. The key fills a property of that name only when the class has one, with a decorator or on its new
instances. A property is read under one name; to read it under an older one too, look for it in a `@Transform` function:

```typescript
import { Expose, Transform } from '@kken94/class-transformer';

export class Contact {
  @Expose()
  @Transform(({ value, obj }) => value ?? obj.mail, { toClassOnly: true })
  email!: string;
}
```

The instance gets the older key too, as any key that the class does not know: `excludeExtraneousValues` leaves those
out.

Several properties may have one name. `plainToInstance` gives the value to each of them, through its own `@Type` and
`@Transform`, and never to a property without `@Expose` that has that name in the class. `instanceToPlain` writes the
last one: to write them together, join them in one and exclude the others.

```typescript
import { Exclude, Expose, plainToInstance, Transform } from '@kken94/class-transformer';

export class Place {
  @Expose({ name: 'location' })
  @Transform(({ value }) => (Array.isArray(value) ? value[0] : undefined), { toClassOnly: true })
  @Transform(({ obj }) => [obj.latitude, obj.longitude], { toPlainOnly: true })
  latitude!: number;

  @Expose({ name: 'location' })
  @Exclude({ toPlainOnly: true })
  @Transform(({ value }) => (Array.isArray(value) ? value[1] : undefined), { toClassOnly: true })
  longitude!: number;
}

const place = plainToInstance(Place, { location: [45, 9] }); // Place { latitude: 45, longitude: 9 }
// instanceToPlain(place) gives { location: [45, 9] } back
```

A property can also come from an object nested in the plain object: `@Expose({ path: ['customer', 'fullName'] })` reads
`customer.fullName` of the plain object into the property, and writes it back there.

```typescript
import { Expose, instanceToPlain } from '@kken94/class-transformer';

export class Order {
  @Expose({ path: ['customer', 'id'] })
  customerId!: number;

  @Expose({ path: ['customer', 'fullName'] })
  customerName!: string;
}

const order = Object.assign(new Order(), { customerId: 7, customerName: 'Ada Lovelace' });
const plainOrder = instanceToPlain(order); // { customer: { id: 7, fullName: 'Ada Lovelace' } }
```

The path is a list of keys, so that a key may contain a dot. Transforming to a class, a key missing on the way, or an
object on the way that is not a plain object, leaves the property out, as a missing key does; the first key, here
`customer`, is not copied as a property of its own, unless a property of the class has that name. Transforming to a
plain object, the properties whose paths start alike share the nested object, and two properties that would take one
place throw a `TypeError` that names both. `instanceToInstance` keeps the names of the class. A path has two keys or
more, each a string other than `''`, `__proto__`, `constructor` and `prototype`, and goes without the `name` option, on
properties only: any other path throws a `TypeError` when the class is defined.

## Naming policies

The `namingPolicy` option writes the properties of classes under other names in plain objects, and reads them back.
`snakeCaseNaming` turns `userId` into `user_id`:

```typescript
import { instanceToPlain, plainToInstance, snakeCaseNaming } from '@kken94/class-transformer';

class Account {
  userId!: number;
  firstName!: string;
}

const account = plainToInstance(Account, { user_id: 1, first_name: 'Ada' }, { namingPolicy: snakeCaseNaming });
const plainAccount = instanceToPlain(account, { namingPolicy: snakeCaseNaming }); // { user_id: 1, first_name: 'Ada' }
```

A policy is a `NamingPolicy`: its `toPlain` function gives the plain name of each property, and its optional `toClass`
function reads a plain name back. Transforming to a class, a plain key goes to the property whose plain name it is, and
a key that spells a property as the class does, such as `userId` here, is left out, so that each property has one
spelling. Any other key goes to the property that `toClass` names, or stays as it is without `toClass`. The properties
that a policy knows are those with the decorators of this library and those that a new instance has (see
[Class fields](#class-fields)): two of them with one plain name, such as `userId` and `userID`, throw a `TypeError` that
names both, unless an `@Expose` gives that name to each, or the transformation leaves one of them out. `plainToInstance`
drops the plain name of a property that it leaves out, unless another property has it, as it drops the names of the
`@Expose` that it does not use, and the keys that `toClass` turns into one of them.

The policy applies to the properties of classes only: the keys of Maps, of records and of plain objects without a class
are data, and keep their names. `@Expose({ name })` and `@Expose({ path })` name their properties themselves, and
`instanceToInstance` keeps the names of the class. The errors of class-validator name the properties of the class, such
as `userId`, not their plain names.

`snakeCaseNaming` puts an underscore before a capital letter that follows a lowercase letter or a digit, and before the
last capital of a run that a lowercase letter follows, then writes the name in lowercase: `XMLHttpRequest` becomes
`xml_http_request`, and `addressLine1` becomes `address_line1`. Its `toClass` removes an underscore between a letter or
a digit and a lowercase letter, and writes that letter as a capital, so a run of capitals comes back as a word:
`xml_http_request` becomes `xmlHttpRequest`.

## Skipping specific properties

To leave a property out of the transformation, use `@Exclude`:

```typescript
import { Exclude } from '@kken94/class-transformer';

export class User {
  id!: number;

  email!: string;

  @Exclude()
  password!: string;
}
```

One `@Exclude` that applies is enough, whatever `@Expose` says, and on a property of an ancestor it holds in the
subclasses too. Its options tell when it applies: in one direction, as in the next section, for some
[groups](#using-groups-to-control-exposed-properties) or in some
[versions](#using-versioning-to-control-exposed-and-excluded-properties).

## Skipping properties in one direction

The `toClassOnly` and `toPlainOnly` options limit a decorator to one direction:

```typescript
import { Exclude } from '@kken94/class-transformer';

export class User {
  id!: number;

  email!: string;

  @Exclude({ toPlainOnly: true })
  password!: string;
}
```

Here `password` is left out only by `instanceToPlain`. A decorator with `toClassOnly` applies to `plainToInstance` and
to `instanceToInstance`, which both make instances.

## Skipping all properties of the class

You can exclude the whole class and expose only the properties you need:

```typescript
import { Exclude, Expose } from '@kken94/class-transformer';

@Exclude()
export class User {
  @Expose()
  id!: number;

  @Expose()
  email!: string;

  password!: string;
}
```

The decorator on a class sets the strategy of that class and of its subclasses: a class without `@Exclude()` or
`@Expose()` of its own takes the strategy of its nearest ancestor that has one, so that a subclass of `User` transforms
only the properties that it exposes too, and never `password`. The decorator of a class itself always wins:

```typescript
import { Expose } from '@kken94/class-transformer';

export class Customer extends User {
  @Expose()
  company!: string;
}

// Exposes every property of Admin and of its subclasses, password included.
@Expose()
export class Admin extends User {}
```

A class with both decorators, and the subclasses that take their strategy from it, follow the strategy of the options.

On a class, `@Exclude` and `@Expose` take the options that tell when they apply: `toClassOnly`, `toPlainOnly`, `groups`,
`since` and `until`. The other transformations take the strategy of the nearest ancestor whose decorator applies, or
that of the options:

```typescript
import { Exclude, Expose } from '@kken94/class-transformer';

// instanceToPlain writes id only; plainToInstance reads both.
@Exclude({ toPlainOnly: true })
export class Credentials {
  @Expose()
  id!: number;

  password!: string;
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
  id!: number;
  private _firstName!: string;
  private _lastName!: string;
  _password!: string;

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
  id!: number;

  name!: string;

  @Expose({ groups: ['user', 'admin'] }) // exposed only to the user and admin groups
  email!: string;

  @Expose({ groups: ['user'] }) // exposed only to the user group
  password!: string;
}

const user1 = instanceToPlain(user, { groups: ['user'] }); // id, name, email and password
const user2 = instanceToPlain(user, { groups: ['admin'] }); // id, name and email
```

`@Exclude` takes groups too, and leaves the property out for them. A decorator with groups does not apply to a
transformation without groups: an `@Expose` with groups then leaves its property out, and an `@Exclude` with groups lets
it through:

```typescript
import { Exclude, instanceToPlain } from '@kken94/class-transformer';

class Member {
  name = 'Ada';

  @Exclude({ groups: ['public'] })
  phone = '555 0100';
}

const forPublic = instanceToPlain(new Member(), { groups: ['public'] }); // { name: 'Ada' }
const forAll = instanceToPlain(new Member()); // { name: 'Ada', phone: '555 0100' }
```

## Using versioning to control exposed and excluded properties

For an API with several versions, `since` and `until` choose the versions that expose a property:

```typescript
import { Expose, instanceToPlain } from '@kken94/class-transformer';

export class User {
  id!: number;

  name!: string;

  @Expose({ since: 0.7, until: 1 }) // exposed from version 0.7, until version 1 excluded
  email!: string;

  @Expose({ since: 2.1 }) // exposed from version 2.1
  password!: string;
}

const user1 = instanceToPlain(user, { version: 0.5 }); // id and name
const user2 = instanceToPlain(user, { version: 0.7 }); // id, name and email
const user3 = instanceToPlain(user, { version: 1 }); // id and name
const user4 = instanceToPlain(user, { version: 2 }); // id and name
const user5 = instanceToPlain(user, { version: 2.1 }); // id, name and password
```

0 is a version like any other: `@Expose({ until: 0 })` leaves a property out from version 0 on.

`@Exclude` takes `since` and `until` too, and leaves the property out in those versions. A decorator with versions
applies to a transformation without a version: `@Expose` then exposes its property, and `@Exclude` leaves it out.

## Converting date strings into Date objects

To turn a date string into a `Date`, give `Date` to `@Type`:

```typescript
import { Type } from '@kken94/class-transformer';

export class User {
  id!: number;

  email!: string;

  @Type(() => Date)
  registrationDate!: Date;
}
```

The conversions are strict: a value becomes a `Date`, a number, a boolean, a string or a `URL` only when it holds one
without doubt, and any other value stays as it is, for the validation to reject.

- `Date` converts a date-time of [RFC 3339](https://www.rfc-editor.org/rfc/rfc3339#section-5.6) with an offset, such as
  `2026-12-16T10:00:00Z` or `2026-12-16T11:00:00.5+01:00`, whose fields make a real date and time; a finite number of
  milliseconds since 1970 within the range of `Date`; and a date, an instance of `Date` or of a subclass of it, which it
  copies into a `Date`. A date without a time, such as `2026-12-25`, a date-time without an offset, whose time would
  depend on the time zone of the machine, February 30 and the leap second `23:59:60` stay as they are. A subclass of
  `Date` converts the same values into instances of itself, calling its constructor with the time value, in milliseconds
  since 1970. It does not convert a value of which its constructor makes an invalid date, as one that takes a year does.
- `Number` converts a finite number and a string that holds a finite decimal number, with an optional sign, fraction and
  exponent, such as `'42'`, `'-1.5'` and `'1e3'`. Blanks, hexadecimal, binary and octal numbers, `'Infinity'`, `'NaN'`
  and the empty string stay as they are.
- `Boolean` converts `true`, `false`, `1`, `0`, `'true'`, `'false'`, `'1'` and `'0'`. Values such as `'yes'` and
  `'TRUE'` stay as they are.
- `String` keeps a string, and converts a finite number, a bigint and a boolean with `String()`: `42` becomes `'42'` and
  `true` becomes `'true'`. `NaN`, the infinities, symbols and functions stay as they are.
- `URL` converts a string that `URL.canParse` accepts without a base, such as `'https://example.com/a'` or
  `'mailto:ada@example.com'`, and a URL, an instance of `URL` or of a subclass of it, which it copies into a `URL`. A
  relative address, such as `'/a/b'`, and any other string stay as they are. Where the platform lacks `URL.canParse`,
  the constructor of `URL` tells them apart. A subclass of `URL` converts the same values into instances of itself,
  calling its constructor with the string, or with the `href` of the URL.

`@Type` converts in every transformation: `instanceToPlain` too makes a `Date` of a string in a property with
`@Type(() => Date)`. The instances of a subclass are no plain values, so a subclass of `Date` or `URL` converts in
`plainToInstance` and `instanceToInstance` only: `instanceToPlain` makes a `Date` or a `URL` of its instances, and
converts no other value. The constructor of a subclass is called with the time value or the string, never through
`createInstance`: a string or a number has no object to give it. An instance of one subclass that another one converts
also gives it its own properties, as the copies of [`instanceToInstance`](#instancetoinstance) get them.

Any other object given to these classes is transformed as it would be without `@Type`: a plain object is copied as an
object without a class, and a date, a URL or an instance of a class is copied with its class, even one whose `toString`
makes a string of it, for the validation to reject; `instanceToPlain` makes a `Date`, a `URL` or a plain object of it.
Implicit conversion follows the same rules.

To accept the dates without a time, such as `2026-12-25`, convert them yourself, for example to the start of the day in
UTC:

```typescript
import { plainToInstance, Transform } from '@kken94/class-transformer';

export class Holiday {
  @Transform(({ value }) => (typeof value === 'string' ? plainToInstance(Date, `${value}T00:00:00Z`) : value), {
    toClassOnly: true,
  })
  day!: Date;
}
```

`@Type(() => Buffer)` converts the values that hold bytes: a string, read as UTF-8; a `Buffer`, a typed array, a
`DataView` or an `ArrayBuffer`, whose bytes it copies; an array of integers from 0 to 255; and the JSON form of a
`Buffer`, `{ "type": "Buffer", "data": [...] }`. It leaves any other value as it is, for the validation to reject, so
that no value makes it allocate more memory than the bytes it holds. It converts each element of any other array, for a
property that holds Buffers. For a string in base64, give `@Transform` a function that calls
`Buffer.from(value, 'base64')`.

Built-in values need no `@Type`: a `Buffer`, a typed array such as `Uint8Array`, a `DataView` or an `ArrayBuffer` is
copied and keeps its class, and a `SharedArrayBuffer` is kept as it is. A date is copied from its time value and a URL
from its `href`, by the constructor of their class: an instance of a subclass of `Date` or `URL` keeps its class in
`plainToInstance` and `instanceToInstance`, and its copy gets the own properties of the instance, transformed with the
decorators of the subclass, while `instanceToPlain` makes a `Date` or a `URL` of it, without them. A `RegExp` is copied
from its source and flags. An object that wraps a primitive, such as `new Number(5)`, is copied with the primitive it
holds. Streams, of Node.js or of the web, are kept as they are, since they can be neither copied nor walked, and so are
the values of Temporal, such as `Temporal.Instant` and `Temporal.PlainDate`, which never change.

Only `String`, `Number`, `Boolean`, `Date`, `URL` and `Buffer`, and the subclasses of `Date` and `URL`, convert values
with `@Type`. Any other class makes instances of objects only, with its constructor called without arguments, which
throws when the constructor needs them (see
[Classes whose constructors need arguments](#classes-whose-constructors-need-arguments)), and leaves any other value as
it is. A date or a URL given to such a class is transformed as it would be without `@Type`: no instance of the class is
made of it.

## Working with arrays, Sets, Maps and records

For an array, `@Type` gives the class of its elements:

```typescript
import { Type } from '@kken94/class-transformer';

export class Photo {
  id!: number;

  name!: string;

  @Type(() => Album)
  albums!: Album[];
}
```

For a `Set`, a `Map` or a subclass of `Array`, also give the collection with the `collection` option. A `Map` is built
from the keys of the plain object.

```typescript
import { Type } from '@kken94/class-transformer';

export class Skill {
  name!: string;
}

export class Weapon {
  name!: string;
  range!: number;
}

export class AlbumCollection extends Array<Album> {
  // custom array methods
}

export class Player {
  name!: string;

  @Type(() => Skill, { collection: Set })
  skills!: Set<Skill>;

  @Type(() => Weapon, { collection: Map })
  weapons!: Map<string, Weapon>;

  @Type(() => Album, { collection: AlbumCollection })
  albums!: AlbumCollection;
}
```

With `experimentalDecorators`, `emitDecoratorMetadata` and reflect-metadata, the library also reads the collection from
the declared type, so `collection` can be left out. `instanceToPlain` turns Sets and arrays into arrays and Maps into
plain objects, and `instanceToInstance` copies each collection into a new one of its class, with the other own
properties of an instance of a subclass (see [`instanceToInstance`](#instancetoinstance)).

`plainToInstance` makes an instance of a subclass of `Array`, `Set` or `Map`, such as `AlbumCollection`, as
[`instanceToInstance`](#instancetoinstance) makes its copies, and fills it with the transformed elements or entries of
the plain value only: its other properties keep what its constructor or `createInstance` gives them, even when the value
is an instance of the subclass.

A property that holds a record, a plain object whose values all have one type, gives `collection: Object`: each value is
transformed to the type, as the elements of an array are, and the keys stay as they are.

```typescript
import { Type } from '@kken94/class-transformer';

export class Gallery {
  @Type(() => Photo, { collection: Object })
  photosByName!: Record<string, Photo>;
}
```

Without the option, such a property holds a plain object like any other: TypeScript records the declared type `Object`
for interfaces and unions too, so it cannot tell a record. A value that is no record, such as an array, a `Map` or a
string, is transformed as a value without a type, for the validation to reject. A record keeps the keys whose value is
`undefined`, with `exposeUnsetFields: false` too.

Only an array or a `Set` fills a collection, so that an object such as `{ "4294967294": "x" }` cannot become an array of
four billion elements. A property that holds a collection transforms any other object as one element: into the class of
its elements, such as `Photo` for `@Type(() => Photo) photos!: Photo[]`, or into a plain copy when `@Type`, `targetMaps`
or the declared type give `Array`, `Set` or one of their subclasses as the class: validate that such a property holds an
array or a `Set`, to reject these values. The transformation visits the elements that an array has, and leaves out its
holes.

Keys are data, whatever their name: a `Map` keeps every entry, and a plain object or a record keeps keys such as
`constructor` and `toString`, but for `__proto__`, which would set its prototype. Only an instance of a class keeps its
methods and getters instead of the values of the plain object. The class of an object is the one of its prototype: a
property named `constructor`, which JSON can give an instance, never changes it.

## Additional data transformation

The `@Transform` decorator changes a value with a function of yours:

```typescript
import { Transform } from '@kken94/class-transformer';

export class Photo {
  id!: number;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value), { toClassOnly: true })
  title!: string;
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
| `signal`  | The `signal` option of an async transformation; undefined in the sync ones.                                                                               |

`value` has the type `unknown`, and so have the values of `obj`, a `Record<string, unknown>`: they come from the data,
which may hold anything, so check a value before using it, as the example above does. In the async transformations, a
property that holds a promise gives the value it resolves to, and so does a function above that returns one.

With several `@Transform` decorators on a property, they run from the top one to the bottom one, each receiving what the
one above returned. `@Transform` also takes the `groups`, `since`, `until`, `toClassOnly` and `toPlainOnly` options.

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
  id!: number;

  @Expose()
  firstName!: string;

  @Expose()
  lastName!: string;

  @Expose({ groups: ['user.email'] })
  email!: string;

  password!: string;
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
    total!: number;

    @Type(() => itemType)
    items!: T[];
  }
  return Page;
}

const UserPage = pageOf(User);
const page = plainToInstance(UserPage, { total: 1, items: [{ name: 'Umed' }] });
// each element of page.items is a User
```

Make each class once, at module level, and reuse it: every call makes another class, whose decorators the library reads
again. The metadata keeps none of them alive.

## Classes whose constructors need arguments

`plainToInstance` and `instanceToInstance` make each instance with `new` and no arguments, then set its properties; only
the instances of `Date`, `URL` and their subclasses are made with a time value or a URL string (see
[Converting date strings into Date objects](#converting-date-strings-into-date-objects)). For a class whose constructor
needs arguments, give the `createInstance` option a function that makes the instances: it receives the class and the
object being transformed, the plain object or the instance being copied, and returns the new instance, whose properties
the transformation then sets as usual.

```typescript
import { plainToInstance, type ClassTransformOptions } from '@kken94/class-transformer';

class Money {
  amount: number;
  currency: string;

  constructor(amount: number, currency: string) {
    this.amount = amount;
    this.currency = currency;
  }
}

// Object.create makes an instance of the class without calling its constructor.
const withoutConstructor: ClassTransformOptions = { createInstance: cls => Object.create(cls.prototype) as object };
const price = plainToInstance(Money, { amount: 5, currency: 'EUR' }, withoutConstructor);

// Or call the constructor with the values of the plain object.
const withConstructor: ClassTransformOptions = {
  createInstance: (cls, source) => {
    const { amount, currency } = source as Record<string, unknown>;
    return cls === Money ? new Money(Number(amount), String(currency)) : (Object.create(cls.prototype) as object);
  },
};
const total = plainToInstance(Money, { amount: 7, currency: 'EUR' }, withConstructor);
```

The function is called for each instance of a class that the transformation makes, nested ones and those of
discriminators included, and for each instance of a subclass of `Array`, `Set` or `Map` that the transformation fills,
with the value that fills it as the source: the collection that `instanceToInstance` copies, or the array, `Set`, `Map`
or plain object whose elements or entries `plainToInstance` transforms. The transformation then adds the transformed
elements or entries: `instanceToInstance` then sets the other own properties of the collection it copies, as it sets
those of any other instance, and `plainToInstance` leaves the other properties of the new collection with what the
function gave them. It is never called for arrays, Sets and Maps themselves, records, plain objects and built-in values,
dates and URLs included: the constructor of a subclass of `Date` or `URL` makes its instances, called with a time value
or a URL string, since a conversion from a string or a number has no object to give the function. It must return an
object, though not necessarily an instance of the class, and for a subclass of `Array`, `Set` or `Map` a new, empty
collection of that kind, which neither an object made with `Object.create` nor the collection it receives is: anything
else makes the transformation throw a `TypeError`. With `exposeDefaultValues`, the properties keep the values that it
gave them. `instanceToPlain` calls it only to learn the declared properties of a class (see
[Enforcing type-safe instances](#enforcing-type-safe-instances)), with an empty object as the source: never the instance
being transformed, whose extra properties would count as declared if the function copied them.

## Implicit type conversion

> **Note:** if you use class-validator together with class-transformer, you probably do not want this option.

The `enableImplicitConversion` option converts values to the types TypeScript declares for the decorated properties, as
`@Type` converts them (see [Converting date strings into Date objects](#converting-date-strings-into-date-objects)). It
needs `experimentalDecorators`, `emitDecoratorMetadata` and reflect-metadata, and has no effect with standard
decorators.

```typescript
import { Expose, plainToInstance } from '@kken94/class-transformer';

class MyPayload {
  @Expose()
  prop!: string;
}

const result1 = plainToInstance(MyPayload, { prop: 1234 }, { enableImplicitConversion: true });
const result2 = plainToInstance(MyPayload, { prop: 1234 }, { enableImplicitConversion: false });

// result1 is { prop: '1234' }: the value became a string
// result2 is { prop: 1234 }: the default
```

A property declared as an array, a `Set`, a `Map` or a subclass of `Array` gets that collection, with its elements as
they are: the declared type does not tell their class, which `@Type` gives.

## Circular references

By default the library does not look for circular references: an object that refers to itself, directly or through other
objects, arrays or Sets, makes the transformation fail with a `MaxDepthExceededError` (see
[Limiting the nesting depth](#limiting-the-nesting-depth)).

With the `enableCircularCheck` option, a property or an element that refers to an object, an array or a `Set` being
transformed is left out. `instanceToInstance` keeps it instead, pointing to the original. The check has a cost, so turn
it on only for data that can have cycles.

## Limiting the nesting depth

A transformation walks values with recursive calls, so a value nested deep enough would overflow the stack: a request
body of a few kilobytes can nest objects thousands of levels deep. Every transformation stops at 64 levels instead, the
default of the `maxDepth` option: each object, array, `Set` and `Map` that it walks is a level, the value it is given
included, and so is an instance of a subclass of `Date` or `URL` whose own properties `plainToInstance` or
`instanceToInstance` copies. A deeper value throws a `MaxDepthExceededError`, which extends `RangeError` and tells the
limit in its `maxDepth` property, never the value:

```typescript
import { MaxDepthExceededError, plainToInstance } from '@kken94/class-transformer';

try {
  plainToInstance(User, userJson, { maxDepth: 16 });
} catch (error) {
  if (error instanceof MaxDepthExceededError) {
    // answer 400 Bad Request
  }
}
```

The option takes a positive integer, or `Infinity` for no limit.

## The metadata storage

`defaultMetadataStorage`, exported from the package root, answers what the decorators say, for the libraries that
describe or check the same plain objects as the transformations, such as a generator of JSON Schemas. `findPlainPlace`
tells where a property is in the plain objects of a transformation, by the rules that the transformation itself follows:

```typescript
import { type AnyClass, defaultMetadataStorage, Expose, TransformationType } from '@kken94/class-transformer';

class Order {
  @Expose({ path: ['customer', 'fullName'] })
  customerName!: string;

  @Expose({ name: 'note', groups: ['staff'] })
  internalNote!: string;

  createdAt!: Date;
}

/** Where a request body has the properties of a class that a library knows, such as those with validation rules. */
function describeBody(cls: AnyClass, properties: string[], groups: string[] = []) {
  return properties.flatMap(property => {
    const place = defaultMetadataStorage.findPlainPlace(cls, property, TransformationType.PLAIN_TO_CLASS, { groups });
    return place === undefined ? [] : [`${property} at ${place.path.join('.')}`];
  });
}

describeBody(Order, ['customerName', 'internalNote', 'createdAt']);
// ['customerName at customer.fullName', 'createdAt at createdAt']
```

It takes the class, the name of the property in the class, the direction and the options of the transformation, and
gives `undefined` for a property that the transformation leaves out. A property that no decorator names is answered as
one that the instances have, since a field of a class leaves no trace. When a naming policy gives two properties one
name, it throws the `TypeError` of the transformation.

`getExposedMetadatas` gives every `@Expose` of the properties of a class and of its ancestors, whatever its direction,
its groups and its versions. What the two methods give is yours: changing it changes no metadata. To add metadata, call
the decorator as a function:

```typescript
import { Expose } from '@kken94/class-transformer';

Expose({ name: 'uid' })(User.prototype, 'id'); // as @Expose({ name: 'uid' }) on User.id
```

Each copy of the library, such as its ESM and its CommonJS build, has a `defaultMetadataStorage` of its own, and all of
them read the same metadata: `clear()` forgets it for every copy. Standard decorators keep their metadata on the class,
so the storage reads it again when the class is next looked up.

### Data shared with other libraries

The decorators applied with `experimentalDecorators`, or called as functions, keep their metadata in plain data under
`Symbol.for('@kken94/class-transformer.metadata-storage.v2')` of the global object, shared by every copy of the library:
an object with `version: 2` and `entries`, a `WeakMap` that gives the entries of each class
(`ClassTransformerSharedData`). Its `revision` grows by one with every change, so that each copy knows when to forget
what it found: a library that adds an entry increments it. `clear()` puts a new `WeakMap` in `entries`, so read the
field each time. Standard decorators keep their entries on the class, under
`Symbol.for('@kken94/class-transformer.decorator-entries.v2')` of its decorator metadata.

The entries of a class are an array of `{ kind, metadata }` (`DecoratorEntry`), in the order in which its decorators
were applied, from the bottom one to the top one. The `kind` is `'type'`, `'transform'`, `'expose'`, `'exclude'` or
`'discriminator'`; the `metadata` has the `propertyName`, undefined for the class itself, the `options` of the decorator
and its function. A library may write entries in either place for the classes it makes, and they are read like those of
decorators: a class has those of the shared data, then those of its own decorator metadata. Entries in another shape
throw a `TypeError` that names the class.

```typescript
import type { ClassTransformerSharedData } from '@kken94/class-transformer';

const key = Symbol.for('@kken94/class-transformer.metadata-storage.v2');
const shared = Reflect.get(globalThis, key) as ClassTransformerSharedData;

class Made {}
shared.entries.set(Made, [{ kind: 'expose', metadata: { propertyName: 'id', options: { name: 'uid' } } }]);
shared.revision++;
```

The transformations read the hierarchy of a class this way. A property takes its `@Type` from the class, or else from
its nearest ancestor that has one. In each direction it takes the `@Expose` that the class gives it for that direction,
or else those of its nearest ancestor that gives it any, and uses the top one that applies. Every `@Exclude` of the
class and of its ancestors that applies leaves it out, whatever `@Expose` says. The `@Transform` decorators of every
class apply, the ancestors' first. The `@Exclude()` or `@Expose()` of the class itself that applies, or else of its
nearest ancestor that has one that applies, sets its strategy. The mapped types of `@kken94/class-validator` read and
write this data. The `v2` of both keys is the version of the data, not of the package: the data only gains optional
fields, and data that its readers could not read would get new keys, in a major version.

## Options

The transformation functions take these options:

| Option                     | Default     | Description                                                                                                                                                                                                              |
| -------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `strategy`                 | none        | `'excludeAll'` transforms only the properties with `@Expose`; `'exposeAll'`, every property, as when the option is left out.                                                                                             |
| `excludeExtraneousValues`  | `false`     | Keeps only the properties with `@Expose`, in both directions; with `@Expose()` on the class or on the ancestor it takes its strategy from, or `strategy: 'exposeAll'` given in the options, the declared properties too. |
| `groups`                   | none        | The groups of the transformation, matched against the `groups` of the decorators.                                                                                                                                        |
| `version`                  | none        | The version of the transformation, matched against the `since` and `until` of the decorators.                                                                                                                            |
| `excludePrefixes`          | none        | Leaves out the properties whose name starts with one of these prefixes.                                                                                                                                                  |
| `ignoreDecorators`         | `false`     | Ignores `@Expose` and `@Exclude`, on the properties and on the classes.                                                                                                                                                  |
| `targetMaps`               | none        | Gives the class of nested properties without `@Type`, for classes you cannot decorate; the last map that names a property, as a key of its own, wins.                                                                    |
| `enableCircularCheck`      | `false`     | Leaves out the properties that refer to an object being transformed.                                                                                                                                                     |
| `enableImplicitConversion` | `false`     | Converts values to the declared types; see [Implicit type conversion](#implicit-type-conversion).                                                                                                                        |
| `exposeDefaultValues`      | `false`     | When transforming to a class, keeps the initializer of a property instead of setting it to `undefined`.                                                                                                                  |
| `exposeUnsetFields`        | `true`      | Keeps the properties whose value is `undefined` in the result.                                                                                                                                                           |
| `maxDepth`                 | `64`        | The deepest nesting of the value; see [Limiting the nesting depth](#limiting-the-nesting-depth).                                                                                                                         |
| `direction`                | `'input'`   | Which plain objects `plainToInstance` reads: those that a client sends, or with `'output'` those that `instanceToPlain` wrote; see [Reading what instanceToPlain wrote](#reading-what-instancetoplain-wrote).            |
| `namingPolicy`             | none        | Names the properties of classes in plain objects; see [Naming policies](#naming-policies).                                                                                                                               |
| `createInstance`           | `new cls()` | Makes the instances of classes; see [Classes whose constructors need arguments](#classes-whose-constructors-need-arguments).                                                                                             |

The async functions also take a `signal`; see [Async transformation](#async-transformation).

### Reading what instanceToPlain wrote

`plainToInstance` reads what a client sends: the names, the groups and the exclusions of its own direction. The answer
of a server has those of `instanceToPlain`. A client that shares the classes of the server reads it with
`direction: 'output'`, and with the options that the server gave to `instanceToPlain`:

```typescript
import { Exclude, Expose, plainToInstance, Type } from '@kken94/class-transformer';

class Invoice {
  @Exclude({ toClassOnly: true }) // the server sets it: it reads none from a client
  id!: number;

  @Expose({ name: 'issuedOn', toPlainOnly: true })
  @Type(() => Date)
  date!: Date;
}

const response = await fetch('/api/invoices/7');
const invoice = plainToInstance(Invoice, (await response.json()) as object, { direction: 'output' });
// invoice has the id, and the date read from issuedOn
```

The names, the paths, the exclusions, the strategies, the groups, the versions and the naming policy are then those of
`instanceToPlain`; the functions of `@Type` and `@Transform` stay those of `plainToInstance`. Properties that write one
name all read it. The other transformations ignore the option.

## Development

Development needs Node.js `^22.22.1 || >=24`, because lint-staged 17 needs Node.js 22.22.1 or later and ESLint 10 does
not support Node.js 23. The range is declared in `devEngines`, so npm 11 stops `npm ci` and `npm run` on another
version; `.nvmrc` names the version used day to day.

TypeScript is pinned to `~6.0.3`, because typescript-eslint 8 supports TypeScript below 6.1 and ts-jest 29 below 7.

```bash
npm ci
npm run verify
```

`npm run verify` runs the checks that need nothing but the repository: Prettier, ESLint and secretlint on every file,
Knip on the files, exports and dependencies that nothing uses, the pins of the GitHub Actions, the length of the release
notes that CHANGELOG.md gives, the licenses of the production dependencies, the type checks of the sources, the tests,
the public types (`test/types`, with both decorator implementations) and the scripts, the TSDoc comments through
TypeDoc, the tests with their coverage floors, the build, and the package checks: publint, Are the Types Wrong, a
browser bundle of each entry within its size budget, the size of the tarball, an install of the tarball in a new project
that fails on any install script in its package.json, and the TypeScript examples of this README, compiled against the
build with both decorator implementations. The tests in `test/functional` run twice, with standard decorators and with
`experimentalDecorators`; `test/standard-decorators` and `test/experimental-decorators` hold the tests of one
implementation only.

CI runs the same checks and, besides them, the dependency audit, the tests on Node.js 22.12.0 and on the newest 22, 24
and 26, a clean install of the packed package that checks the README examples and every entry with TypeScript 5.2.2, 6.0
and 7 and loads it on Node.js 22.12.0, Bun and Deno, and actionlint and zizmor on `.github/workflows`.
`npm run test:mutation` runs the mutation tests of Stryker, which CI also runs once a month; they only report. The git
hooks, the release steps and what each check expects are in [CONTRIBUTING.md](CONTRIBUTING.md).

ESLint caps a file at 400 lines and a function at 50, blank lines and comments aside; the tests are exempt. The specs
directly in `test/` check the project itself: the names and folders of the files (`naming.spec.ts`, with the settings of
this repository in `naming.config.ts`), and that no module of `src/` imports itself through other modules
(`import-cycles.spec.ts`). Jest runs the tests of each file in a random order and prints its seed, which
`npm test -- --seed=<seed>` repeats. The tests run in the America/St_Johns time zone unless `TZ` names another one, and
CI runs them once more in UTC.

`npm run bench` builds the package and measures `plainToInstance` and `instanceToPlain` with tinybench, on a few shapes
of data, with the build in `dist/` and with the newest earlier release of the package on npm, or class-transformer 0.5.1
while there is none. It fetches that release into a temporary folder, without installing it, and prints how many times
faster `dist/` is. `npm run bench -- <spec>` compares with another release, or with anything that `npm pack` accepts,
such as `class-transformer@0.4.0`. The numbers depend on the machine: compare builds within one run. It is not part of
`npm run verify`. `test/functional/property-based.spec.ts` checks with fast-check the rules that hold for whole ranges
of values, such as the conversions and the round trips, on values it generates.

## Release notes

See the [changelog](https://github.com/kKen94/class-transformer/blob/main/CHANGELOG.md).
