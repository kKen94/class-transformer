# class-transformer

[![CI](https://github.com/kKen94/class-transformer/actions/workflows/continuous-integration-workflow.yml/badge.svg)](https://github.com/kKen94/class-transformer/actions/workflows/continuous-integration-workflow.yml)
[![npm
version](https://img.shields.io/npm/v/@kken94/class-transformer)](https://www.npmjs.com/package/@kken94/class-transformer)

Transform plain objects into instances of your classes and back, with decorators that choose what is exposed, renamed,
converted or left out.

> This is a maintained fork of [typestack/class-transformer](https://github.com/typestack/class-transformer), whose last
> release is 0.5.1 (2021). It runs on current TypeScript and Node.js, with standard decorators and with
> `experimentalDecorators`, from an ESM and a CommonJS build. The
> [migration guide](https://github.com/kKen94/class-transformer/blob/main/MIGRATION.md) has the steps from 0.5 and from
> 1.x, and the [changelog](https://github.com/kKen94/class-transformer/blob/main/CHANGELOG.md) the changes of each
> version.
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
  - [A discriminator on the class](#a-discriminator-on-the-class)
    - [A hierarchy in several files](#a-hierarchy-in-several-files)
  - [Choosing the class from the value](#choosing-the-class-from-the-value)
- [Values of other libraries](#values-of-other-libraries)
- [Exposing getters and method return values](#exposing-getters-and-method-return-values)
- [Exposing properties with different names](#exposing-properties-with-different-names)
- [Naming policies](#naming-policies)
- [Skipping specific properties](#skipping-specific-properties)
  - [Skipping a property of some objects](#skipping-a-property-of-some-objects)
- [Skipping properties in one direction](#skipping-properties-in-one-direction)
- [Skipping all properties of the class](#skipping-all-properties-of-the-class)
- [Skipping private properties, or some prefixed properties](#skipping-private-properties-or-some-prefixed-properties)
- [Using groups to control exposed properties](#using-groups-to-control-exposed-properties)
- [Using versioning to control exposed and excluded properties](#using-versioning-to-control-exposed-and-excluded-properties)
- [Converting date strings into Date objects](#converting-date-strings-into-date-objects)
- [Working with arrays, Sets, Maps and records](#working-with-arrays-sets-maps-and-records)
- [Additional data transformation](#additional-data-transformation)
  - [Sharing a transformation](#sharing-a-transformation)
  - [Giving the functions a context](#giving-the-functions-a-context)
- [Transforming what methods return](#transforming-what-methods-return)
- [Working with generics](#working-with-generics)
- [Classes whose constructors need arguments](#classes-whose-constructors-need-arguments)
- [Implicit type conversion](#implicit-type-conversion)
- [Circular references](#circular-references)
- [Limiting the nesting depth](#limiting-the-nesting-depth)
- [The metadata storage](#the-metadata-storage)
  - [Data shared with other libraries](#data-shared-with-other-libraries)
- [Options](#options)
  - [Leaving out undefined and null](#leaving-out-undefined-and-null)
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
[migration guide](https://github.com/kKen94/class-transformer/blob/main/MIGRATION.md#from-05) has the other steps, and
[those from 1.x](https://github.com/kKen94/class-transformer/blob/main/MIGRATION.md#from-1x).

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
`undefined` values, while `Object.assign` copies them. With `exposeUnsetFields: false`, the instances that
`plainToInstance` and `instanceToInstance` make go without the fields that hold `undefined`:

```typescript
import { plainToInstance } from '@kken94/class-transformer';

class UserChanges {
  firstName!: string;
  lastName!: string;
}

// UserChanges { firstName: 'Umed' }: lastName is no key of it, so the user keeps its own
const changes = plainToInstance(UserChanges, { firstName: 'Umed' }, { exposeUnsetFields: false });
Object.assign(user, changes);
```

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

The class may be abstract when it has [`@Discriminator`](#a-discriminator-on-the-class): the plain object then names the
subclass to make.

An instance of a class is an object, so `plainToInstance` makes it from an object: given a string, a number or any other
value that is not an object, or an array that holds one, it throws a `TypeError`, and its types accept objects, arrays,
`null` and `undefined` only. `null` and `undefined` come back as they are. A built-in object, such as a `Date`, a `URL`
or a `Uint8Array`, comes back copied, as it would in a property, although the result type names the class: give
`plainToInstance` only the objects that hold the properties. A `Map` given with `Map`, or a `Set` given with `Set`, or
with a subclass of them, comes back as a new instance of that class, made as [`instanceToInstance`](#instancetoinstance)
makes the copies of collections, that holds only the entries or the elements of the value, transformed as those of a
property that holds a `Map` or a `Set`. A value of type `unknown`, such as what `JSON.parse` returns, is narrowed to an
object first. The types do not compare the object with the class, whose names, dates and optional properties may differ
in it: to check an object that you write yourself, add `satisfies` with the type that it should have.

```typescript
import { plainToInstance } from '@kken94/class-transformer';

const body: unknown = JSON.parse('{ "firstName": "Umed" }');
const fromBody = typeof body === 'object' ? plainToInstance(User, body) : undefined;
```

The built-in classes `String`, `Number`, `Boolean`, `BigInt`, `Date`, `URL` and `Buffer`, and the subclasses of `Date`
and `URL`, take values of any type instead, and convert them as `@Type` does (see
[Converting date strings into Date objects](#converting-date-strings-into-date-objects)): a value they cannot convert
comes back as it is, so their result has the type `unknown`:

```typescript
import { plainToInstance } from '@kken94/class-transformer';

const homepage = plainToInstance(URL, 'https://example.com/'); // a URL
const holiday = plainToInstance(Date, '2026-12-25'); // '2026-12-25': a date without a time stays a string
```

A property that the plain object lacks, or holds as `undefined`, keeps its default: the value that the new instance has
from an initializer, from its constructor or from the
[`createInstance` option](#classes-whose-constructors-need-arguments).

```typescript
import { Expose, plainToInstance } from '@kken94/class-transformer';

class PageRequest {
  @Expose({ name: 'page_size' })
  size = 10;

  sort = 'name';
}

const firstPage = plainToInstance(PageRequest, {}); // PageRequest { size: 10, sort: 'name' }
```

The `@Transform` functions of a property with `@Expose` run on the default too, as on a value of the plain object;
without `@Expose`, they run only when the plain object has the key. A property without a default becomes `undefined`.
`null` is a value: it takes the place of the default, unless [`exposeNullFields`](#leaving-out-undefined-and-null) is
false.

### instanceToPlain

Transforms an instance into a plain object, ready for `JSON.stringify`. Its type is `Record<string, unknown>`, or an
array of them for an array: the decorators choose its properties when the code runs, so check a value before using it.

```typescript
import { instanceToPlain } from '@kken94/class-transformer';

const plainPhoto = instanceToPlain(photo);
const json = JSON.stringify(instanceToPlain(photo));
```

A date and a value of another library give what they would in a property, although the result type is a record: a
`Date`, and for an `ObjectId` the string that its `toJSON()` returns (see
[Values of other libraries](#values-of-other-libraries)). A `bigint` gives its decimal text, wherever it is, and a
`BigInt64Array` or a `BigUint64Array` an array of such texts: JSON has none, and `JSON.stringify` throws an error for
one.

### instanceToInstance

Transforms an instance into a new instance of its class: a copy that applies the decorators.

```typescript
import { instanceToInstance } from '@kken94/class-transformer';

const copy = instanceToInstance(photo);
```

The copy is deep but for the [values of other libraries](#values-of-other-libraries), which it shares with the instance:
those of classes without decorators, such as an `ObjectId`.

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

Use the `ignoreDecorators` option to copy every property, whatever `@Expose`, `@Exclude` and `@Transform` say, on the
properties and on the classes. The functions of `@Transform` do not run then, while `@Type` and `@Discriminator` still
give the class of each value. The option does the same in `plainToInstance` and `instanceToPlain`, which then writes a
value that a function would hide.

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

`id` is there, holding `undefined`, since every field is a property of new instances: [Class fields](#class-fields) says
how to leave such fields out.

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

`instanceToPlain` and `instanceToInstance` take the class of an instance from the instance: an instance of a subclass is
written with its own decorators, and never shows a property that the class named by `@Type` leaves out. The fields that
the subclass adds go out too, unless the class named has `@Exclude()`; a getter or a method that only the subclass
exposes does not.

```typescript
import { Exclude, Expose, instanceToPlain, Type } from '@kken94/class-transformer';

@Exclude()
class PublicUser {
  @Expose()
  id = 1;
}

class Account extends PublicUser {
  @Expose()
  email = 'ada@example.com';
}

class Post {
  @Type(() => PublicUser)
  author: PublicUser = new Account();
}

const plainPost = instanceToPlain(new Post()); // { author: { id: 1 } }
```

A property whose values show more than the class it names takes a discriminator, as in the next sections, or no `@Type`.
An instance of a class that does not extend the one named is transformed into that one: so an entity becomes the object
of a response.

### Providing more than one type option

When a nested object can be of several classes, give `@Type` a discriminator: the `property` that holds the name of the
subtype, and the `subTypes`, each with the class as `value` and its `name`, a string or a number. The instances leave
out the discriminator property, unless you set `keepDiscriminatorProperty: true`. The plain object keeps it: a
transformation never changes the values it is given.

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
With a discriminator, the type function is not called.

`plainToInstance` refuses an object whose name is missing, or is none of those listed, with a `DiscriminatorError`,
which extends `TypeError`. Its `path` has the keys that lead to the name in the plain object, and its `names` those that
are accepted there. The message says both, and never holds the value received: a server can send it to its client.

```typescript
import { DiscriminatorError, plainToInstance } from '@kken94/class-transformer';

try {
  plainToInstance(Album, albumJson);
} catch (error) {
  if (error instanceof DiscriminatorError) {
    // answer 400 Bad Request with error.message, such as:
    // topPhoto.__type must be one of the following values: landscape, portrait, underwater
  }
}
```

A value that is no object, such as `null` or a string, stays as it is, for the validation to reject, and an instance of
one of the classes listed needs no name. To take the objects with another name too, give the discriminator a `fallback`,
such as `fallback: () => UnknownPhoto`: they become instances of its class. When a `@Transform` function or
`createInstance` calls `plainToInstance` for a value, and it fails so, the error gets the keys that lead to the value,
and the first error as its `cause`.

`instanceToPlain` writes the name of the class on the plain objects it makes, never on the instances, whatever the
decorators and the options say of the property. A class listed under several names gets the one that the instance holds,
as an instance made with `keepDiscriminatorProperty` does, or else the first. An instance of a subclass that is not
listed goes by the name of its nearest ancestor that is, and leaves out what this one leaves out. The fields that it
adds go out: list the subclass, or give these fields `@Exclude()`. For an instance of any other class it throws a
`TypeError`, unless it is one of the `fallback`, which is written with the name that it holds, if any. A plain object
keeps the name that it holds, and follows the decorators of the class that this names.

`instanceToInstance` keeps the class of every instance, listed or not, and makes of a plain object an instance of the
class that it names.

`subTypes` also takes a function that returns the list, for classes defined later or in modules that import each other;
for a class and its subclasses in files of their own, see [A hierarchy in several files](#a-hierarchy-in-several-files).
It is called once, when a value first needs it, and so is `fallback`.

### A discriminator on the class

For a hierarchy of classes, put `@Discriminator` on the class that the others extend. It takes the options of the
discriminator above, and `keepDiscriminatorProperty`, and holds wherever a value has that class: for `plainToInstance`
itself, and for every property whose type is the class.

```typescript
import { Discriminator, instanceToPlain, plainToInstance, Type } from '@kken94/class-transformer';

@Discriminator({
  property: 'type',
  subTypes: () => [
    { value: Dog, name: 'dog' },
    { value: Cat, name: 'cat' },
  ],
})
export abstract class Animal {
  name!: string;
}

export class Dog extends Animal {
  barks!: boolean;
}

export class Cat extends Animal {
  lives!: number;
}

export class Zoo {
  @Type(() => Animal)
  animals!: Animal[];
}

const dog = plainToInstance(Animal, { type: 'dog', name: 'Rex', barks: true }); // a Dog
const plainDog = instanceToPlain(dog); // { name: 'Rex', barks: true, type: 'dog' }
```

`subTypes` is a function here, since the subclasses are defined after the class that they extend. List every class that
the values can have, the one with the decorator too when it has instances of its own. `plainToInstance` asked for a
class of the hierarchy that is not listed throws a `TypeError` that names it, and so does `instanceToPlain` given an
instance of one, unless an ancestor of its is listed, whose name it then takes.

A subclass accepts its own name, and those of the classes that extend it: `plainToInstance(Dog, { type: 'cat' })` throws
a `DiscriminatorError`. When it accepts no other class, the name may be missing: `plainToInstance(Dog, {})` is a `Dog`.
The `fallback` counts only where its class is the one asked for, or extends it.

The constructor of an abstract class must be public for TypeScript to accept the class here, in `@Type` and in
`plainToInstance`: a `protected` one is a compiler error in the three places.

`instanceToPlain` writes the name wherever the instance is, in a property without `@Type` too. A hierarchy of classes
takes one `@Discriminator`: with two, the first use of the class throws a `TypeError`. The `discriminator` that the
`@Type` of a property gives comes before the one of the class, and so does its `keepDiscriminatorProperty`.

#### A hierarchy in several files

The example above works because its classes are in one file. When each has a file of its own, the file of `Animal` would
import those of `Dog` and `Cat`, which import it to extend `Animal`: the program fails when it starts, whatever
`subTypes` is, since a class cannot extend one that is not defined yet. Leave the decorator out of the file of `Animal`,
and call it as a function in another file, which imports them all:

<!-- not compiled: it imports the files of the example -->

```typescript
// animals.ts
import { Discriminator } from '@kken94/class-transformer';
import { Animal } from './animal.js';
import { Cat } from './cat.js';
import { Dog } from './dog.js';

Discriminator({
  property: 'type',
  subTypes: [
    { value: Dog, name: 'dog' },
    { value: Cat, name: 'cat' },
  ],
})(Animal);

export { Animal, Cat, Dog };
```

Import the classes from this file everywhere else, so that no transformation runs before the call.

### Choosing the class from the value

When the data has no name for its classes, the type function can tell them apart. It receives the `value`, the `object`
that holds the property, the `newObject` being built, the name of the `property` and the
[`context`](#giving-the-functions-a-context) of the transformation:

```typescript
import { plainToInstance, Type } from '@kken94/class-transformer';

class TextBlock {
  text!: string;
}

class ImageBlock {
  url!: string;
}

class Page {
  @Type(({ value }) => (typeof value === 'object' && value !== null && 'url' in value ? ImageBlock : TextBlock))
  blocks!: (TextBlock | ImageBlock)[];
}

const page = plainToInstance(Page, { blocks: [{ text: 'Rome' }, { url: 'rome.jpg' }] });
// page.blocks holds a TextBlock and an ImageBlock
```

A function that reads the `value` is asked for each element of an array, a `Set`, a `Map` or a record, in nested arrays
too. One that does not, such as `() => Photo`, is asked once for the property. In `plainToInstance` the value is what
the client sent, of any type: check it, as above, before you read a property of it. In `instanceToPlain` it is what the
`@Transform` functions made of the value. Read it by its name: a copy of the options made by spreading them does not
hold it. A collection without elements shows an undefined value, and what the function then returns or throws after
reading it is dropped. The function may return a class with `@Discriminator`.

Such a function belongs to a property. For the value that you give to `plainToInstance`, choose the class yourself: put
the choice in a function of its own, such as `blockClassOf`, and call `plainToInstance(blockClassOf(json), json)`.

A JSON Schema cannot show the classes that such a function chooses. A discriminator puts them in the document, and so
does a rule of `@kken94/class-validator` such as
`@AnyOf([[IsInstance(ImageBlock), ValidateNested()], [IsInstance(TextBlock), ValidateNested()]])`.

## Values of other libraries

A value whose class has no decorators belongs to someone else: the `ObjectId` of a database driver, a `Decimal`, a
`File`. This library does not know what its properties mean, and does not take it apart.

```typescript
import { instanceToInstance, instanceToPlain } from '@kken94/class-transformer';

// A class of another library, whose state is out of reach.
class ObjectId {
  #hex = '65f0c0c0c0c0c0c0c0c0c0c0';

  toJSON() {
    return this.#hex;
  }
}

class Order {
  id = new ObjectId();
}

const order = new Order();
const plainOrder = instanceToPlain(order); // { id: '65f0c0c0c0c0c0c0c0c0c0c0' }
const orderCopy = instanceToInstance(order); // an Order with the same ObjectId
```

What becomes of such a value depends on the class that its place names, with `@Type`, with `targetMaps`, or with the
declared type under implicit conversion:

| Its place names                         | `instanceToPlain`                                                                                      | `plainToInstance`                   | `instanceToInstance`                                                        |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------ | ----------------------------------- | --------------------------------------------------------------------------- |
| no class                                | what its `toJSON()` returns, transformed; without one, its own properties                              | the value itself                    | the value itself                                                            |
| its class, or one that it extends       | the same                                                                                               | the value itself                    | a new instance of its class, or the value itself when a copy would break it |
| another class, and the value is a list  | an array of its items, each transformed as an instance of the class named                              | an array of instances of that class | the value itself                                                            |
| another class, and the value is no list | the properties that the decorators of that class choose; the same as in the first row when it has none | a new instance of that class        | a new instance of that class                                                |

- A class has decorators when it or an ancestor has one of this library or a rule of class-validator, or when it is a
  `target` of `targetMaps`. The `toJSON()` of its instances is never called: its decorators choose what goes out.
- A list is an object that gives its items to `for...of`, such as the collection of an object-relational mapper. A
  discriminator names the class of its items too.
- `instanceToInstance` makes the new instance with `new` and no arguments, then sets its own properties. It keeps the
  value itself when there is nothing to copy, since the value has no own properties, as `Headers`, or when `new` throws,
  as for a `Decimal`. This holds at every place of a copy, also for the value given to the function. `createInstance`,
  when given, makes these instances instead, and its errors are thrown. A copy loses what a class with own properties
  keeps in private fields: list such a class in `keepInstancesOf`.
- A class that you name for the value of another library, such as the document of a database, leaves out only what it
  excludes: the other own properties of the value go out too. Of a value with a `toJSON()`, those that no decorator
  exposes go out only when what `toJSON()` returns has them, with a value other than `undefined`, and as it gives them:
  a password that it masks goes out masked. So the field where a document of Mongoose keeps its data, password included,
  stays out. The exposed properties are read from the instance. A text, `null` or a promise has no properties.
  `toJSON()` is called once, and only for such properties.
- `instanceToInstance` reads such a value in the same way for the instance that it makes of that class, and so does
  `plainToInstance`, also for the value given to it and for a class to make that has no decorators:
  `plainToInstance(UserDto, document)` takes no password that `UserDto` excludes, nor the field that holds it. An
  instance of the class to make gives its own properties, without a call to its `toJSON()`.
- Give `@Exclude()` to a class that you name for a value without a `toJSON()`, and `@Expose()` to the properties that go
  out: then nothing else does.
- The rules hold for your own classes without decorators too. To get a new instance of one in a property, name it with
  `@Type` in `instanceToInstance`, or give the class any decorator.
- An array, a `Set` and a `Map` have their own rules (see
  [Working with arrays, Sets, Maps and records](#working-with-arrays-sets-maps-and-records)). `instanceToPlain` gives
  what the `toJSON()` of one of a subclass without decorators returns only where its place names no class.
- A value is kept with all that it holds, unless this library has something to do in it: an object that is no list and
  has no `toJSON()` is remade when it holds, at any depth, a promise or an instance of a class with decorators.
- The values given to a transformation are transformed: `plainToInstance` makes instances of the class given, also of
  the nested values of that class, and `instanceToInstance` copies the values given and those of the same classes in
  them, so that a tree is copied whole. Like any other value, it keeps those that a copy would break.
- The properties of a value without a `toJSON()` are those that `JSON.stringify` writes. A `File`, a `Blob`, a `Headers`
  and an error without fields of its own have none, so they give `{}`: the message of an error may hold what a client
  must not read. To send it, give your error class a `toJSON()` that returns the name and the message, or the property
  that holds the error a `@Transform` that does.
- What `toJSON()` returns is transformed as a value without a type, and a promise as one that a property holds. A
  `toJSON()` may call `instanceToPlain(this)`, which then transforms the properties; an `async` one must do it before
  its first `await`, or the two call each other without end.
- The built-in values have rules of their own (see
  [Converting date strings into Date objects](#converting-date-strings-into-date-objects)), and plain objects are data,
  whose `toJSON` is a key like any other.

Name with `@Type` the class of the items of a list. Without it, `instanceToPlain` gives what the `toJSON()` of the list
makes of them, which may be plain objects that have lost their decorators, with the properties that these exclude. In a
copy, a list and a value with a `toJSON()` are kept with all that they hold, excluded properties included: send what
`instanceToPlain` makes, never a copy.

To hand the plain object to a library that wants its own values in it, such as a database driver, keep them with the
`keepInstancesOf` option. Every transformation then leaves the instances of these classes and of their subclasses as
they are, at every place, whatever `@Type` and the decorators say; the `@Transform` functions still run.

```typescript
import { instanceToPlain } from '@kken94/class-transformer';
import { ObjectId } from 'mongodb';

await orders.insertOne(instanceToPlain(order, { keepInstancesOf: [ObjectId] }));
```

`plainToInstance` leaves a string or a number at such a place as it is. Read it with a `@Transform` function that makes
the value only from text that is right, and leaves the rest for the validation to reject:

```typescript
import { Transform } from '@kken94/class-transformer';
import { IsInstance } from '@kken94/class-validator';
import { ObjectId } from 'mongodb';

class Post {
  @IsInstance(ObjectId)
  @Transform(({ value }) => (typeof value === 'string' && ObjectId.isValid(value) ? new ObjectId(value) : value), {
    toClassOnly: true,
  })
  author!: ObjectId;
}
```

`@Type(() => ObjectId)` is for values that are instances already, never for what a client sends: of an object such as
`{}` it makes `new ObjectId()`, a random id that the validation accepts.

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

A plain object has no functions, as JSON has none. A property that holds one, such as an arrow function bound to the
instance, is left out, unless `@Expose()` asks for what the function returns:

```typescript
import { Expose, instanceToPlain } from '@kken94/class-transformer';

class Task {
  id = 1;

  save = () => 'saved';

  @Expose()
  label = () => `Task ${this.id}`;
}

const plainTask = instanceToPlain(new Task()); // { id: 1, label: 'Task 1' }
```

`instanceToPlain` calls the function with the object as `this`, and transforms what it returns as the value of the
property, with its `@Type`; `instanceToPlainAsync` waits for the promise of an async method. The `@Transform` functions
of the property run before, and receive the function itself. A class that a property holds is left out with `@Expose()`
too, since only `new` calls it, and with `ignoreDecorators` no function is called. The functions in the data go the same
way: a nested plain object, a `Map` and a record are written without them, while in an array or a `Set` a function keeps
its place, where `JSON.stringify` writes `null`. `plainToInstance` and `instanceToInstance` keep functions as they are.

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

Where the property has an initializer, `value` is that default, never `undefined`: ask the plain object first, with
`obj.email ?? obj.mail ?? value`. The instance gets the older key too, as any key that the class does not know:
`excludeExtraneousValues` leaves those out.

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
object on the way that is not a plain object, counts as a missing property, which keeps its default; the first key, here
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
subclasses too. Its options tell when it applies: for some objects, as below, in
[one direction](#skipping-properties-in-one-direction), for some [groups](#using-groups-to-control-exposed-properties)
or in some [versions](#using-versioning-to-control-exposed-and-excluded-properties).

### Skipping a property of some objects

The `if` option is a condition: the property is left out of the objects for which it returns true.

```typescript
import { Exclude, instanceToPlain } from '@kken94/class-transformer';

class Member {
  name = 'Ada';
  isPhonePublic = false;

  @Exclude({ if: ({ obj }) => obj.isPhonePublic !== true, toPlainOnly: true })
  phone = '555 0100';
}

const plainMember = instanceToPlain(new Member()); // { name: 'Ada', isPhonePublic: false }
```

The condition receives what a [`@Transform` function](#additional-data-transformation) receives. It is asked before
these functions and before the conversion of `@Type`, with the `value` that the object holds: in the async functions,
what a promise resolves to. It must return a boolean: one that returns a promise makes the transformation throw a
`TypeError`. It is for properties: `@Exclude({ if })` on a class throws one when the class is defined.

In `plainToInstance` the object is what a client sent, so do not let it decide what the client may set. Let the
[`context`](#giving-the-functions-a-context) decide, which your code gives:

```typescript
import { Exclude, plainToInstance, type TransformFnParams } from '@kken94/class-transformer';

interface Session {
  isAdmin: boolean;
}

// True without a context too, so that a transformation that forgets it lets nothing through.
const unlessAdmin = ({ context }: TransformFnParams<unknown, object, Session | undefined>) => !context?.isAdmin;

class Registration {
  name!: string;

  @Exclude({ if: unlessAdmin, toClassOnly: true })
  role = 'member';
}

const body = { name: 'Ada', role: 'admin' };
const byGuest = plainToInstance(Registration, body, { context: { isAdmin: false } }); // role is 'member'
const byAdmin = plainToInstance(Registration, body, { context: { isAdmin: true } }); // role is 'admin'
```

A property left out of a new instance keeps the value that its class gives it, here `'member'`. For instances without
such values, make them [without the constructor](#classes-whose-constructors-need-arguments).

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

To change the strategy for the value of one property, such as one whose class you cannot decorate, transform it with a
[`@Transform` function](#additional-data-transformation):

```typescript
import { Expose, instanceToPlain, Transform } from '@kken94/class-transformer';

class Size {
  width = 7;
}

class Picture {
  @Expose()
  @Transform(({ value, options }) => instanceToPlain(value, { ...options, strategy: 'exposeAll' }), {
    toPlainOnly: true,
  })
  size = new Size();
}

const plainPicture = instanceToPlain(new Picture(), { strategy: 'excludeAll' }); // { size: { width: 7 } }
```

The decorator of a class comes before the option, so a nested class with `@Expose()` keeps all its properties. An object
without a class, such as the document of a JSON column, is data: it keeps all its keys, at any depth, with `strategy`
and with `excludeExtraneousValues`, and the instances in it follow their own decorators. So `plainToInstance` lets
through whatever object a client sends for an exposed property without a type, such as `{ "$gt": "" }` in the place of a
string: give the property a rule, a `@Type` or a `@Transform`.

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

One of the groups of a decorator is enough for it to apply. To ask for several of them together, read the groups of the
transformation in a [condition](#skipping-a-property-of-some-objects):

```typescript
import { Exclude, type ExcludeOptions, instanceToPlain } from '@kken94/class-transformer';

/** Leaves a property out unless the transformation has all of these groups. */
function unlessAll(...groups: string[]): ExcludeOptions {
  return { if: ({ options }) => !groups.every(group => options.groups?.includes(group)) };
}

class Employee {
  name = 'Ada';

  @Exclude(unlessAll('admin', 'payroll'))
  salary = 5000;
}

const forAdmin = instanceToPlain(new Employee(), { groups: ['admin'] }); // { name: 'Ada' }
const forPayroll = instanceToPlain(new Employee(), { groups: ['admin', 'payroll'] }); // { name: 'Ada', salary: 5000 }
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

The conversions are strict: a value becomes a `Date`, a number, a `bigint`, a boolean, a string or a `URL` only when it
holds one without doubt, and any other value stays as it is, for the validation to reject.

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
- `BigInt` keeps a `bigint`, and converts a string of decimal digits with an optional sign, such as
  `'9007199254740993123'`, and a safe integer. The empty string, blanks, `'0x1f'`, `'1.0'`, `'1e3'`, a boolean and an
  integer past `Number.MAX_SAFE_INTEGER`, which may have lost digits before it came, stay as they are.
- `Boolean` converts `true`, `false`, `1`, `0`, `'true'`, `'false'`, `'1'` and `'0'`. Values such as `'yes'` and
  `'TRUE'` stay as they are.
- `String` keeps a string, and converts a finite number, a `bigint` and a boolean with `String()`: `42` becomes `'42'`
  and `true` becomes `'true'`. `NaN`, the infinities, symbols and functions stay as they are.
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

Any other object given to these classes is transformed as it would be without `@Type`, even one whose `toString` makes a
string of it, for the validation to reject: a plain object is copied as an object without a class, a date and a URL are
copied with their class, and an instance of a class follows that class, or the rules of
[Values of other libraries](#values-of-other-libraries). Implicit conversion follows the same rules, and leaves the
values of a property declared as a `symbol` as they are.

A long id, such as one of a `bigint` column of a database, travels as a string: `JSON.parse` rounds a number past 2^53,
and `JSON.stringify` throws an error for a `bigint`. `@Type(() => BigInt)` reads the string, and `instanceToPlain`
writes it, for every `bigint` that it meets, with `@Type` or without. The `@Transform` functions receive the `bigint`
itself.

```typescript
import { instanceToPlain, plainToInstance, Type } from '@kken94/class-transformer';

export class Payment {
  @Type(() => BigInt)
  id!: bigint;
}

const payment = plainToInstance(Payment, { id: '9007199254740993123' }); // Payment { id: 9007199254740993123n }
const plainPayment = instanceToPlain(payment); // { id: '9007199254740993123' }
```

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
copied and keeps its class, but for the arrays of bigints in `instanceToPlain`, and a `SharedArrayBuffer` is kept as it
is. A date is copied from its time value and a URL from its `href`, by the constructor of their class: an instance of a
subclass of `Date` or `URL` keeps its class in `plainToInstance` and `instanceToInstance`, and its copy gets the own
properties of the instance, transformed with the decorators of the subclass, while `instanceToPlain` makes a `Date` or a
`URL` of it, without them. A `RegExp` is copied from its source and flags. An object that wraps a primitive, such as
`new Number(5)`, is copied with the primitive it holds, but for a `bigint`, whose text `instanceToPlain` writes.
Streams, of Node.js or of the web, are kept as they are, since they can be neither copied nor walked, and so are the
values of Temporal, such as `Temporal.Instant` and `Temporal.PlainDate`, which never change.

Only `String`, `Number`, `Boolean`, `BigInt`, `Date`, `URL` and `Buffer`, and the subclasses of `Date` and `URL`,
convert values with `@Type`. Any other class makes instances of objects only, with its constructor called without
arguments, which throws when the constructor needs them (see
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

The elements may have several classes, each told by a name in it or by the type function (see
[Providing more than one type option](#providing-more-than-one-type-option)). The lists of other libraries have rules of
their own (see [Values of other libraries](#values-of-other-libraries)).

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
`undefined` or `null`, whatever `exposeUnsetFields` and `exposeNullFields` say.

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
| `context` | The `context` option of the transformation; undefined without it.                                                                                         |
| `signal`  | The `signal` option of an async transformation; undefined in the sync ones.                                                                               |

`value` has the type `unknown`, and so have the values of `obj`, a `Record<string, unknown>`: they come from the data,
which may hold anything, so check a value before using it, as the example above does. In the async transformations, a
property that holds a promise gives the value it resolves to, and so does a function above that returns one. In
`plainToInstance`, a property with `@Expose` that the plain object lacks gives [its default](#plaintoinstance).

With several `@Transform` decorators on a property, they run from the top one to the bottom one, each receiving what the
one above returned. `@Transform` also takes the `groups`, `since`, `until`, `toClassOnly` and `toPlainOnly` options.

Where you know the types, state them: that of the value, that of the object that holds it and that of the context, in
this order. They are the type arguments of `@Transform`, and those of `TransformFnParams`, the type of what the function
receives; `TypeHelpOptions`, for the function of `@Type`, takes that of the value and that of the context.

```typescript
import { Transform, type TransformFnParams } from '@kken94/class-transformer';

export class Parcel {
  // Transforming to a plain object, the value is what the class says.
  @Transform(({ value }: TransformFnParams<number>) => value.toFixed(2), { toPlainOnly: true })
  weight!: number;

  @Transform<string, Parcel>(({ value, obj }) => value || `parcel of ${obj.weight} kg`, { toPlainOnly: true })
  label!: string;
}
```

Nothing checks these types when the code runs. Transforming to a class, the value and its object are what a client sent,
which may be of any type: check them there.

### Sharing a transformation

To convert a type in the same way wherever it is, keep the `@Transform` in a decorator of your own:

```typescript
import { type MemberDecorator, Transform } from '@kken94/class-transformer';
import { ObjectId } from 'mongodb';

const ObjectIdProperty = (): MemberDecorator =>
  Transform(({ value }) => (typeof value === 'string' && ObjectId.isValid(value) ? new ObjectId(value) : value), {
    toClassOnly: true,
  });

class Comment {
  @ObjectIdProperty()
  id!: ObjectId;

  @ObjectIdProperty()
  author!: ObjectId;
}
```

`@Transform` is for properties, not for classes. To compute a value for every instance of a class, let a second property
of the class read the same key:

```typescript
import { Expose, plainToInstance, Transform, Type } from '@kken94/class-transformer';

class Asset {
  @Expose()
  ref!: string;

  @Expose({ name: 'ref', toClassOnly: true })
  @Transform(({ value }) => `https://cdn.example.com/${String(value)}`, { toClassOnly: true })
  url!: string;
}

class Article {
  @Type(() => Asset)
  cover!: Asset;
}

const article = plainToInstance(Article, { cover: { ref: 'a.jpg' } });
// article.cover has the ref 'a.jpg' and the url 'https://cdn.example.com/a.jpg'
```

### Giving the functions a context

What the functions need from outside the value, such as the user of a request, goes in the `context` option. The
functions of `@Transform` and `@Type` and the [conditions of `@Exclude`](#skipping-a-property-of-some-objects) receive
it, at any depth and in every transformation:

```typescript
import { instanceToPlain, Transform } from '@kken94/class-transformer';

interface Session {
  isAdmin: boolean;
}

class Product {
  name = 'Desk';

  @Transform<number, Product, Session>(({ value, context }) => (context.isAdmin ? value : 0))
  margin = 30;
}

const session: Session = { isAdmin: false };
const plainProduct = instanceToPlain(new Product(), { context: session }); // { name: 'Desk', margin: 0 }
```

They receive it as you gave it: the library never reads, copies or changes it. Without the option it is `undefined`:
state its type as `Session | undefined` where a transformation may go without one. The `options` that a `@Transform`
function receives hold it too, so a function that runs a transformation of its own hands it on with the other options,
as `plainToInstance(Label, value, options)` does.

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

When another property says what the items are, one class is enough: its type function reads the `object` that holds
them, in `plainToInstance` the plain one.

```typescript
import { plainToInstance, Type } from '@kken94/class-transformer';

class Page<T> {
  kind!: string;

  @Type(({ object }) => (object.kind === 'photos' ? Photo : User))
  items!: T[];
}

const photos = plainToInstance(Page<Photo>, { kind: 'photos', items: [{ id: 1 }] });
// each element of photos.items is a Photo
```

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

`withoutConstructor` also gives instances without the initial values of their class: they hold only what the plain
object has, and the exposed properties that it lacks as `undefined`.

The function is called for each instance of a class that the transformation makes, nested ones and those of
discriminators included, never for a [value of another library](#values-of-other-libraries) that it keeps, and for each
instance of a subclass of `Array`, `Set` or `Map` that the transformation fills, with the value that fills it as the
source: the collection that `instanceToInstance` copies, or the array, `Set`, `Map` or plain object whose elements or
entries `plainToInstance` transforms. The transformation then adds the transformed elements or entries:
`instanceToInstance` then sets the other own properties of the collection it copies, as it sets those of any other
instance, and `plainToInstance` leaves the other properties of the new collection with what the function gave them. It
is never called for arrays, Sets and Maps themselves, records, plain objects and built-in values, dates and URLs
included: the constructor of a subclass of `Date` or `URL` makes its instances, called with a time value or a URL
string, since a conversion from a string or a number has no object to give the function. It must return an object,
though not necessarily an instance of the class, and for a subclass of `Array`, `Set` or `Map` a new, empty collection
of that kind, which neither an object made with `Object.create` nor the collection it receives is: anything else makes
the transformation throw a `TypeError`. The properties that the plain object lacks keep the values that it gave them.
`instanceToPlain` calls it only to learn the declared properties of a class (see
[Enforcing type-safe instances](#enforcing-type-safe-instances)), with an empty object as the source: never the instance
being transformed, whose extra properties would count as declared if the function copied them.

## Implicit type conversion

> **Note:** if you use class-validator together with class-transformer, you probably do not want this option.

The `enableImplicitConversion` option converts values to the types TypeScript declares for the decorated properties,
such as `number`, `bigint` or `Date`, as `@Type` converts them (see
[Converting date strings into Date objects](#converting-date-strings-into-date-objects)). It needs
`experimentalDecorators`, `emitDecoratorMetadata` and reflect-metadata, and has no effect with standard decorators.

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
included, and so are an instance of a subclass of `Date` or `URL` whose own properties `plainToInstance` or
`instanceToInstance` copies, and a value whose `toJSON()` `instanceToPlain` calls. A deeper value throws a
`MaxDepthExceededError`, which extends `RangeError` and tells the limit in its `maxDepth` property, never the value:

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
gives `undefined` for a property that the transformation leaves out. When a
[condition](#skipping-a-property-of-some-objects) may leave the property out of some objects, the `conditional` of the
place is true: a schema then does not require it. A property that no decorator names is answered as one that the
instances have, since a field of a class leaves no trace. When a naming policy gives two properties one name, it throws
the `TypeError` of the transformation.

`findDeclaredType` gives what the `@Type` of a property says before any value is there: the `type`, the class that its
function names whatever it receives, which may be `BigInt`, and the `collection` option. Ask it rather than the function
itself, which may choose the class from the value or from the context, and would answer with one of them: `type` is then
undefined. `findDiscriminator` tells how a value names its class: ask it for the property first, then for the class that
`findDeclaredType` gives. It lists what `plainToInstance` accepts there, with the `fallback`.

```typescript
import { type AnyClass, defaultMetadataStorage } from '@kken94/class-transformer';

/** Says which classes the values of a property can have. */
function describeClasses(cls: AnyClass, property: string) {
  const type = defaultMetadataStorage.findDeclaredType(cls, property)?.type;
  const discriminator =
    defaultMetadataStorage.findDiscriminator(cls, property) ?? (type && defaultMetadataStorage.findDiscriminator(type));
  if (discriminator === undefined) return type === undefined ? [] : [type.name];
  return discriminator.subTypes.map(({ name, value }) => `${value.name} when ${discriminator.property} is ${name}`);
}

describeClasses(Album, 'photos'); // ['Photo'] with @Type(() => Photo) on photos
```

An empty list without a `fallback` means that the class has a discriminator in its hierarchy that does not list it:
`plainToInstance` throws a `TypeError` for it.

`getExposedMetadatas` gives every `@Expose` of the properties of a class and of its ancestors, whatever its direction,
its groups and its versions. What the methods give is yours: changing it changes no metadata. To add metadata, call the
decorator as a function:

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
class and of its ancestors that applies leaves it out, whatever `@Expose` says, and one with a condition leaves it out
of the objects for which the condition is true. The `@Transform` decorators of every class apply, the ancestors' first.
The `@Exclude()` or `@Expose()` of the class itself that applies, or else of its nearest ancestor that has one that
applies, sets its strategy. The one `@Discriminator` of a hierarchy holds for all its classes. The mapped types of
`@kken94/class-validator` read and write this data. The `v2` of both keys is the version of the data, not of the
package: the data only gains optional fields, and data that its readers could not read would get new keys, in a major
version.

## Options

The transformation functions take these options:

| Option                     | Default     | Description                                                                                                                                                                                                                                                            |
| -------------------------- | ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `strategy`                 | none        | `'excludeAll'` transforms only the properties with `@Expose`; `'exposeAll'`, every property, as when the option is left out. An object without a class keeps all its keys.                                                                                             |
| `excludeExtraneousValues`  | `false`     | Keeps only the properties with `@Expose`, in both directions; with `@Expose()` on the class or on the ancestor it takes its strategy from, or `strategy: 'exposeAll'` given in the options, the declared properties too. An object without a class keeps all its keys. |
| `groups`                   | none        | The groups of the transformation, matched against the `groups` of the decorators.                                                                                                                                                                                      |
| `version`                  | none        | The version of the transformation, matched against the `since` and `until` of the decorators.                                                                                                                                                                          |
| `excludePrefixes`          | none        | Leaves out the properties whose name starts with one of these prefixes.                                                                                                                                                                                                |
| `ignoreDecorators`         | `false`     | Ignores `@Expose` and `@Exclude`, on the properties and on the classes, and `@Transform`. `@Type` and `@Discriminator` still apply.                                                                                                                                    |
| `targetMaps`               | none        | Gives the class of nested properties without `@Type`, for classes you cannot decorate; the last map that names a property, as a key of its own, wins.                                                                                                                  |
| `keepInstancesOf`          | none        | The classes whose instances every transformation leaves as they are; see [Values of other libraries](#values-of-other-libraries).                                                                                                                                      |
| `enableCircularCheck`      | `false`     | Leaves out the properties that refer to an object being transformed.                                                                                                                                                                                                   |
| `enableImplicitConversion` | `false`     | Converts values to the declared types; see [Implicit type conversion](#implicit-type-conversion).                                                                                                                                                                      |
| `exposeUnsetFields`        | `true`      | Keeps the properties whose value is `undefined`; see [Leaving out undefined and null](#leaving-out-undefined-and-null).                                                                                                                                                |
| `exposeNullFields`         | `true`      | Keeps the properties whose value is `null`; see [Leaving out undefined and null](#leaving-out-undefined-and-null).                                                                                                                                                     |
| `maxDepth`                 | `64`        | The deepest nesting of the value; see [Limiting the nesting depth](#limiting-the-nesting-depth).                                                                                                                                                                       |
| `direction`                | `'input'`   | Which plain objects `plainToInstance` reads: those that a client sends, or with `'output'` those that `instanceToPlain` wrote; see [Reading what instanceToPlain wrote](#reading-what-instancetoplain-wrote).                                                          |
| `context`                  | none        | What the functions of `@Transform` and `@Type` and the conditions of `@Exclude` receive from your code; see [Giving the functions a context](#giving-the-functions-a-context).                                                                                         |
| `namingPolicy`             | none        | Names the properties of classes in plain objects; see [Naming policies](#naming-policies).                                                                                                                                                                             |
| `createInstance`           | `new cls()` | Makes the instances of classes; see [Classes whose constructors need arguments](#classes-whose-constructors-need-arguments).                                                                                                                                           |

The async functions also take a `signal`; see [Async transformation](#async-transformation).

### Leaving out undefined and null

By default a transformation keeps the properties that hold `undefined` or `null`. `exposeUnsetFields: false` leaves out
those that hold `undefined`, and `exposeNullFields: false` those that hold `null`:

```typescript
import { instanceToPlain, plainToInstance } from '@kken94/class-transformer';

class Settings {
  theme = 'light';
  language!: string | null;
}

const settings = plainToInstance(Settings, { theme: null, language: null }, { exposeNullFields: false });
// Settings { theme: 'light', language: undefined }: a property left out keeps the value that the class gives it

settings.language = null;
const plainSettings = instanceToPlain(settings, { exposeNullFields: false }); // { theme: 'light' }
```

The value that counts is the one that the `@Transform` functions made and, in the async functions, the one that a
promise resolved to. Both options apply at any depth, to nested objects and to the entries of Maps too. They leave alone
the elements of arrays and Sets, which keep their place, and the values of records, which are data. A property at a
`path` of `@Expose` is left out with the nested objects that would hold nothing else.

`exposeUnsetFields: false` also leaves out the fields of a new instance that hold `undefined`, whatever the plain object
has: see [Class fields](#class-fields). To leave out the `null` of one property only, give it a
[condition](#skipping-a-property-of-some-objects): `@Exclude({ if: ({ value }) => value === null })`.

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
name all read it. The conditions of `@Exclude` are not asked: what is in the plain object went out. The other
transformations ignore the option.

The names are those of the class that `@Type` gives. An instance of a subclass that gives a property another name is
written with that name, and only a [discriminator](#a-discriminator-on-the-class) tells `plainToInstance` which subclass
it was.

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

The [changelog](https://github.com/kKen94/class-transformer/blob/main/CHANGELOG.md) lists the changes of each version,
and the [migration guide](https://github.com/kKen94/class-transformer/blob/main/MIGRATION.md) says what to do about
them.
