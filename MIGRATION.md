# Migrating to class-transformer 2.0

Two guides, each straight to 2.0: [from 0.5](#from-05), the original `class-transformer`, and [from 1.x](#from-1x), the
earlier versions of `@kken94/class-transformer`.

Some changes give no error, and can send or accept more or less than before. These need your attention first:

| Look at                                               | Because now                                                                              | From     |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------- | -------- |
| `@Type(() => Date)`, `Number`, `Boolean`, `String`    | a value that does not hold one without doubt [stays as it is](#conversions)              | 0.5      |
| subclasses of a class with `@Exclude()`               | they [hide what they do not expose](#subclasses) too                                     | 0.5      |
| properties with `@Expose()` and an initializer        | a body without them [keeps the default](#defaults)                                       | 0.5, 1.x |
| `@Exclude({ toClassOnly })`, `'excludeAll'`           | the other direction, and objects without a class, [go whole](#class-options)             | 0.5, 1.x |
| `PartialType` and the other mapped types of NestJS    | they [lose these decorators](docs/setup.md#the-mapped-types-of-nestjs), without an error | 0.5      |
| `ignoreDecorators`, and values that have a `toJSON()` | [masks do not run](#ignoredecorators); [`toJSON()` does](#tojson)                        | 0.5, 1.x |

## From 0.5

This guide is for those who use the original [`class-transformer`](https://github.com/typestack/class-transformer), up
to 0.5.1, directly or through NestJS.

1. Check that you have Node.js 22.12 or later, or a bundler for the browser, and TypeScript 5.2 or later. Then change
   the package:

   ```bash
   npm uninstall class-transformer
   npm install @kken94/class-transformer
   ```

2. Change the imports from `class-transformer` to `@kken94/class-transformer`. Everything comes from the root of the
   package: deep imports, such as `class-transformer/cjs/storage`, are gone. In NestJS, give the package to the
   `ValidationPipe` and to the `ClassSerializerInterceptor`, as in the [README](README.md#with-nestjs). You can keep the
   original class-validator.
3. Replace what loads the original package by its name, and does not see the decorators of this one:
   - `PartialType`, `PickType`, `OmitType` and `IntersectionType` of `@nestjs/mapped-types` and `@nestjs/swagger`:
     [what to use instead](docs/setup.md#the-mapped-types-of-nestjs);
   - [the libraries built on the original package](docs/setup.md#libraries-built-on-the-original-package), such as
     routing-controllers.
4. Run [the script that finds the places](#find-the-places), and compare them with
   [the changes that give no error](#changes-that-give-no-error).
5. Compile, and settle [what the compiler finds](#what-the-compiler-finds).
6. Run your tests, and settle [the errors of a running program](#errors-of-a-running-program).

`experimentalDecorators` goes on working as it is. Moving to standard decorators is
[a step of its own](#moving-to-standard-decorators), for later or never.

### Find the places

Run this in the folder of your project. It changes nothing, and works for 0.5 and for 1.x. Where a title has no lines
below it, the script found nothing:

```bash
find_in() { grep -rn --include='*.ts' --exclude='*.d.ts' --exclude-dir=node_modules --exclude-dir=dist "$@" .; }
look() { printf '\n== %s\n' "$1"; find_in -E -e "$2"; }

look 'Mapped types' '@nestjs/(mapped-types|swagger)'
look 'Conversions' '@Type\(([^=]*=> *(Date|Number|Boolean|String|URL|Buffer) *[,)]|\))|enableImplicitConversion'
look 'Subclasses, class options' '^(export )?@(Exclude|Expose)\('
look 'Defaults' 'exposeDefaultValues|createInstance|plainToClassFromExist'
look 'Defaults: @Expose above an initializer' '@Expose\([^)]*\) .* = '
find_in -A3 -e '@Expose(' | grep ' = '
look 'Strategies' 'excludeAll|excludeExtraneousValues|exposeUnsetFields'
look 'toJSON' 'toJSON\('
look 'Masks' 'ignoreDecorators'
look 'Copies' '[iI]nstanceToInstance|classToClass'
look 'Discriminators' 'discriminator:'
look 'Type functions' 'newObject'
look 'Names' '@Expose\(\{'
look 'Errors' 'instanceof (Type|Range)Error'
look 'Metadata' 'defaultMetadataStorage|MetadataStorage'
```

### Changes that give no error

The most common ones come first. "Before" is 0.5, and 1.x too where the title says so.

#### Conversions

`@Type` with `Date`, `Number`, `Boolean`, `String` or `Buffer`, and `enableImplicitConversion`, convert a value only
when it holds one without doubt. Any other value stays as it is, for the validation to reject.

```typescript
import { plainToInstance, Type } from '@kken94/class-transformer';

class Filter {
  @Type(() => Boolean)
  active!: boolean;

  @Type(() => Number)
  page!: number;

  @Type(() => Date)
  from!: Date;
}

plainToInstance(Filter, { active: 'false', page: '', from: '2026-12-25' });
// before: Filter { active: true, page: 0, from: 2026-12-25T00:00:00.000Z }
// now:    Filter { active: false, page: '', from: '2026-12-25' }
```

A date needs its time and its offset, as in `2026-12-25T00:00:00Z`. For a property that also takes a date alone, copy
the `@Transform` of [Dates without a time](docs/values.md#dates-without-a-time).

`@Type(() => URL)` now makes a `URL` of a string that holds one; before, the string stayed. The
[guide](docs/values.md#conversions) has the rules of each class.

#### Subclasses

`@Exclude()` and `@Expose()` on a class hold for its subclasses. Before, a subclass sent every property that it did not
exclude.

```typescript
import { Exclude, Expose, instanceToPlain } from '@kken94/class-transformer';

@Exclude()
class Person {
  @Expose()
  id = 1;

  password = 'secret';
}

class Employee extends Person {
  office = 'Rome';
}

instanceToPlain(new Employee());
// before: { id: 1, password: 'secret', office: 'Rome' }
// now:    { id: 1 }
```

Give `@Expose()` to the properties of the subclass that go out, here `office`. To go back to what it did, put
`@Expose()` on the subclass itself.

#### Defaults

From 0.5 and from 1.x. `plainToInstance` keeps the value that the class gives to a property when the plain object lacks
it, or holds it as `undefined`. Before, a property with `@Expose` became `undefined`. The option `exposeDefaultValues`
is gone: remove it.

```typescript
import { Expose, plainToInstance } from '@kken94/class-transformer';

class PageRequest {
  @Expose()
  size = 10;
}

plainToInstance(PageRequest, {});
// before: PageRequest { size: undefined }
// now:    PageRequest { size: 10 }
```

- A rule such as `@IsDefined()` now accepts an object without the property.
- The body of a partial update now holds the defaults of what the client left out, and would write them over the stored
  values: remove the defaults from such a class.
- The `@Transform` functions of a property with `@Expose` run on the default. One that reads an older key asks `obj`
  first: `({ value, obj }) => obj.email ?? obj.mail ?? value`.

#### `toJSON()`

From 0.5 and from 1.x. A value whose class has no decorators, such as an `ObjectId`, belongs to another library.
`instanceToPlain` writes what its `toJSON()` returns, and the other functions keep the value itself.

```typescript
import { instanceToPlain } from '@kken94/class-transformer';
import { ObjectId } from 'mongodb';

instanceToPlain({ id: new ObjectId('65f0c0c0c0c0c0c0c0c0c0c0') });
// before: { id: { i0: 6680768, i1: 12632256, ... } }
// now:    { id: '65f0c0c0c0c0c0c0c0c0c0c0' }
```

- Remove the `@Transform` functions that you wrote for this.
- The collection of an object-relational mapper may write its items without their decorators, with what `@Exclude()`
  hides: name the class of the items with `@Type`.
- A class of yours that has a `toJSON()` and no decorators is written by its `toJSON()` too. To have it written property
  by property, give it a decorator, such as `@Expose()` on the class.
- `instanceToInstance` keeps such a value, and a list of another library, with what `@Exclude()` hides in it. Send what
  `instanceToPlain` makes, never a copy.
- `plainToInstance` and `instanceToPlain` with a class of yours for such a value, such as a document of Mongoose, take
  the properties that the class does not expose from what its `toJSON()` returns. To read one that `toJSON()` lacks,
  expose it.

[Values of other libraries](docs/values.md#values-of-other-libraries) has the rules.

#### Class options

From 0.5 and from 1.x. The options of `@Exclude` and `@Expose` on a class now count: `toClassOnly`, `toPlainOnly`,
`groups`, `since` and `until`. Before, the decorator chose the properties in both directions.

```typescript
import { Exclude, instanceToPlain } from '@kken94/class-transformer';

@Exclude({ toClassOnly: true })
class Account {
  password = 'secret';
}

instanceToPlain(new Account());
// before: {}
// now:    { password: 'secret' }
```

Remove the option to keep what the class did.

**`strategy: 'excludeAll'`** and `excludeExtraneousValues` choose the properties of classes. An object without a class
is data, and keeps its keys. Before, it became `{}`. In the classes that you transform with one of these options, look
at the properties with `@Expose()` and no `@Type`:

- `plainToInstance` takes whatever object a client sends for them, such as `{ "$gt": "" }` in the place of a string.
  Give them a rule of class-validator, a `@Type` or a `@Transform`.
- `instanceToPlain` writes all that they hold. Name with `@Type` a class that has `@Exclude()` and exposes what may go
  out.

#### `ignoreDecorators`

From 0.5 and from 1.x. The option ignores `@Transform` too. `instanceToPlain` then writes the whole of a value that a
function masks, such as the number of a card, and `plainToInstance` takes a value as it came. From 0.5, it also ignores
the decorators on classes: a class with `@Exclude()` gave nothing before, and gives every property now.

#### Functions in a property

From 0.5 and from 1.x. `instanceToPlain` leaves out a property that holds a function, such as an arrow function. Before,
it called the function and sent what it returned. Give the property `@Expose()` to have that back.

#### Names

- **`@Expose({ name })` keeps to its options.** `plainToInstance` reads the property under its name only, and only in
  the `groups` and the versions of the decorator. With `toClassOnly` or `toPlainOnly`, the name holds in that direction
  only. Before, `{ name: 'in', toClassOnly: true }` also wrote the property as `in`.
- **Several `@Expose` on one property all count**, from 1.x too. A transformation uses the top one of those that apply;
  before, one took the place of the others. Check the names that they give. `plainToInstance` drops a key that is the
  name of an `@Expose` that it does not use.
- **`instanceToInstance` keeps the names of the class.** Before, the copy held a renamed property under its plain name.
- **A version of 0 counts.** `@Expose({ until: 0 })` leaves the property out from version 0 on. Before, it set no limit.

#### Copies and collections

- **`instanceToInstance` keeps the class of collections**: a `Set` stays a `Set`, and an instance of a subclass of
  `Array`, `Set` or `Map` stays one, with its other properties. Before, most became arrays and Maps.
- **A collection holds only its elements.** The elements that the constructor of such a subclass adds are removed: add
  them afterwards. The constructor is called without arguments; where it needs some, the
  [`createInstance` option](docs/options.md#classes-whose-constructors-need-arguments) returns a new, empty collection.
- **A date and a URL keep their class.** The constructor of a subclass of `Date` or `URL` makes the copy, from a time
  value or a URL string. Where it takes something else, `@Type(() => Date)` or `@Type(() => URL)` on the property gives
  a plain one instead.
- **An instance of a class without decorators**, in a property without `@Type`, stays the same object in a copy and in
  `plainToInstance`, from 1.x too. Give the class a decorator to have a new one.

#### Smaller changes

- **`exposeUnsetFields: false`** leaves the fields that hold `undefined` out of the instances too, from 1.x too. Check
  the code that reads their keys.
- **`excludeExtraneousValues` with `@Expose()` on the class** keeps the properties that the class declares. Before, it
  kept none.
- **An instance of a subclass under `@Type(() => Base)`** follows the decorators of the subclass too, and keeps its
  class in a copy, from 1.x too. It never shows what `Base` leaves out. Before, it showed what only the subclass
  excludes.
- **`instanceToPlain` writes a `bigint` as its text**, from 1.x too. Before, `JSON.stringify` threw an error for it, or
  ran your `toJSON`.
- **A `Map` given to `plainToInstance` with a class** throws a `TransformationError`, from 1.x too. Before, the instance
  had none of its entries. Give `Object.fromEntries(map)`.
- **The `options` that a `@Transform` function receives** hold only those that you give, from 1.x too. Before, they held
  the default of each other option, such as `exposeNullFields: true`.
- **A type function next to a `discriminator`** is never called, from 1.x too. To choose the class yourself, drop the
  discriminator and [read the `value`](docs/nested-objects.md#choosing-the-class-from-the-value).

### What the compiler finds

- **`plainToClass`, `classToPlain` and the other functions** that 0.5 had deprecated are gone:

  | Before                                   | Now                                                   |
  | ---------------------------------------- | ----------------------------------------------------- |
  | `plainToClass(cls, plain)`               | `plainToInstance(cls, plain)`                         |
  | `classToPlain(object)`                   | `instanceToPlain(object)`                             |
  | `serialize(object)`                      | `JSON.stringify(instanceToPlain(object))`             |
  | `deserialize(cls, json)`                 | `plainToInstance(cls, JSON.parse(json) as object)`    |
  | `deserializeArray(cls, json)`            | `plainToInstance(cls, JSON.parse(json) as unknown[])` |
  | `plainToClassFromExist(instance, plain)` | `plainToInstance` with `createInstance`, below        |
  | `classToPlainFromExist(object, plain)`   | `Object.assign(plain, instanceToPlain(object))`       |
  | `classToClassFromExist(object, target)`  | `Object.assign(target, instanceToInstance(object))`   |

  To fill an instance that exists, return it from `createInstance`. The properties that the plain object lacks keep the
  values of the instance:

  ```typescript
  import { plainToInstance } from '@kken94/class-transformer';

  plainToInstance(User, userJson, {
    createInstance: (cls, source) => (source === userJson ? user : new cls()),
  });
  ```

- **`'value' is of type 'unknown'`**, or `'obj.photos' is of type 'unknown'`, in a `@Transform` function: both were
  `any`. Check the value. With `toPlainOnly`, where your own code made it, you can state its type instead:
  `({ value }: TransformFnParams<string>) => value.trim()`, or
  `({ obj }: TransformFnParams<unknown, Album>) => obj.photos.length`.
- **The values of what `instanceToPlain` returns** are `unknown` too: check them before use.
- **`plainToInstance` refuses a value of type `unknown`**: narrow it to an object or an array first. With a built-in
  class, such as `Date`, it returns `unknown`, since a value that it cannot convert comes back as it is.
- **The type function of `@Type`** returns a class, and `ClassConstructor<T>` is `new (...args: never[]) => T`.
- **`TransformationType`** is an object, no longer an enum: replace `TransformationType[type]` with comparisons.
- **`defaultMetadataStorage`** comes from the root of the package, and has [other methods](#the-metadata-storage).

### Errors of a running program

Three of them come from what a client sends, and have one class, `TransformationError`, with the `path` of the wrong
value and the `reason`. Answer 400 Bad Request to it, as
[this recipe](docs/recipes.md#how-do-i-answer-400-to-a-wrong-body) shows, and for NestJS
[the pipe](https://github.com/kKen94/class-validator/blob/main/docs/nestjs.md#the-pipe) of `@kken94/class-validator`:

- **`MaxDepthExceededError`**: the value is nested deeper than 64 levels. Before, the stack overflowed at some depth.
  For data that is deeper, raise the [`maxDepth` option](docs/options.md#nesting-depth), to a few hundred levels at
  most: the call stack ends there, and 0.5 reached about two thousand. Entities that refer to each other throw it too:
  [this recipe](docs/recipes.md#how-do-i-write-entities-that-refer-to-each-other) writes them.
- **`DiscriminatorError`**, from 1.x too: the discriminator names no class of the list, or is missing. Before, the
  object became an instance of the class that `@Type` names. To accept such objects, add a
  [`fallback`](docs/nested-objects.md#a-name-that-is-unknown-or-missing).
- **`TransformationError`** itself: `plainToInstance` was given a string or another primitive. Before, it gave the value
  back.

The others are `TypeError`s that say what to change:

- **`@Type()` without a type function**, without reflect-metadata and `emitDecoratorMetadata`: write
  `@Type(() => Photo)`.
- **A decorator on a `static` member** or on one named with a symbol: remove it, it had no effect.
- **`@Expose({ name })` on a class**, from 1.x too: remove the name, it had no effect.
- **`subTypes` that are empty**, or lack a class or a name, from 1.x too: complete the list.
- **A `@Transform` function that returns a promise**: use `plainToInstanceAsync`, `instanceToPlainAsync` or
  `instanceToInstanceAsync`, which wait for it.
- **A read-only property** of a subclass of `Array`, `Set`, `Map`, `Date` or `URL`, which a copy cannot set: give it
  `@Exclude()`.

### Moving to standard decorators

Remove `experimentalDecorators` and `emitDecoratorMetadata` from `tsconfig.json`. Standard decorators come without the
declared types: give every `@Type` a type function, and the `collection` option to Maps, Sets and subclasses of `Array`.
`enableImplicitConversion` has no effect with them. [Setup](docs/setup.md) compares the two.

## From 1.x

1. Install the packages that you use at 2.0 with one command, since each asks for the others at that version:

   ```bash
   npm install @kken94/class-transformer@2 @kken94/class-validator@2 @kken94/routing-controllers@2
   ```

2. Run `npm ls @kken94/class-transformer`: no dependency may bring 1.x. The two versions do not know each other's
   classes, and 2.0 throws a `TypeError` that names a class decorated with 1.x.
3. Run [the script that finds the places](#find-the-places), and compare them with the changes below.
4. Compile, and run your tests.

From 1.0, follow [Migrating from 1.0](CHANGELOG.md#migrating-from-10) too, in the changelog of 1.1.0.

### Changes from 1.x that give no error

These entries of the guide above hold for 1.x as they are written, the first ones first:

1. [`toJSON()`](#tojson): the values of other libraries.
2. [Class options](#class-options): `toClassOnly` and `toPlainOnly` on a class, and `strategy: 'excludeAll'`.
3. [Defaults](#defaults): the properties that a plain object lacks.
4. [`ignoreDecorators`](#ignoredecorators): it ignores `@Transform` too.
5. [Functions in a property](#functions-in-a-property): they are left out.
6. Several `@Expose` on a property, in [Names](#names).
7. The entries of [Copies and collections](#copies-and-collections) and [Smaller changes](#smaller-changes) that say
   "from 1.x too".

Three more concern 1.x only:

- **`@Transform` on a property with `@Expose({ path })`** also runs when the path is missing, with the default or
  `undefined` as `value`. Check the value before you use it.
- **A property declared as `bigint`, with `enableImplicitConversion`**, holds a `bigint`. Before, it held the text or
  the number of the plain object. Check the code that reads it.
- **`newObject`, in a type function**: in the async functions it holds only what comes before the first property that
  they wait for. Read `object`, which is whole.

### Errors from 1.x

- [`DiscriminatorError`](#errors-of-a-running-program), and the `TypeError`s of that list that say "from 1.x too".
- `MaxDepthExceededError` no longer extends `RangeError`, and `plainToInstance` given a string no longer throws a
  `TypeError`: code that catches these two catches `TransformationError` instead.
- The compiler asks for `context` in tests that call a function of `@Transform` or `@Type` themselves, and for `value`
  in those of `@Type`: add them to the parameter.
- The compiler finds the methods of `defaultMetadataStorage` that are gone, below.
- Code that calls a `TypeFunction`, or reads the `properties` of a `TargetMap`, may find `BigInt`, which is no
  constructor.

### The metadata storage

`defaultMetadataStorage` tells what the decorators mean in a transformation, no longer how they were written:

| Before                                                                         | Now                                                           |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------- |
| `findExposeMetadata`, `findExposeMetadataByCustomName`, `getExposedProperties` | `findPlainPlace`                                              |
| `findExcludeMetadata`, `getExcludedMetadatas`, `getExcludedProperties`         | `findPlainPlace`: `undefined` for a property left out         |
| `getStrategy`                                                                  | `findPlainPlace`                                              |
| `findTypeMetadata`                                                             | `findDeclaredType` and `findDiscriminator`                    |
| `getExposedMetadatas`                                                          | the same, with every `@Expose` of a property                  |
| `findTransformMetadatas`                                                       | gone, without a replacement                                   |
| `addExposeMetadata`, `addTypeMetadata` and the other `add` methods             | the decorator as a function: `Expose()(User.prototype, 'id')` |

Code that writes the shared metadata itself uses another key and another form:
[Data shared with other libraries](docs/metadata.md#data-shared-with-other-libraries) describes them.
