# Changelog

The notable changes of each release, in the format of [Keep a Changelog][keep-a-changelog]. The versions follow
[Semantic Versioning][semver], and these changes are breaking, so they come only in a major version:

- removing or renaming an export, a decorator or an option, or changing what one of them does as documented;
- changing the public types so that code that compiled before, with a supported version of TypeScript and the same
  settings, fails to compile;
- raising a floor: the oldest supported version of Node.js or of TypeScript, in the Requirements of the README.

A fix that makes the library do what its documentation says comes in a patch version, even when code relied on the bug,
and its entry under Fixed says so.

## [Unreleased]

### Breaking Changes

- `@Exclude` and `@Expose` on a class apply only where their options say: in the direction that `toClassOnly` or
  `toPlainOnly` leaves, for their `groups`, and in their versions, from `since` to `until`. The other transformations
  take the strategy of the nearest ancestor whose decorator applies, or that of the options. In 1.x such a decorator set
  the strategy of every transformation, whatever its options. So `@Exclude({ toClassOnly: true })` on a class no longer
  limits `instanceToPlain`, which writes the whole object, and `@Exclude({ toPlainOnly: true })` no longer limits
  `plainToInstance`, which accepts every property: remove the option to keep what 1.x did
  ([typestack/class-transformer#289](https://github.com/typestack/class-transformer/issues/289)).
- `strategy: 'excludeAll'` chooses the properties of classes only. An object without a class, such as the document of a
  JSON column, keeps all its keys, at any depth. In 1.x it became `{}`, and so did the value of a property with
  `@Type(() => Object)` under `excludeExtraneousValues`
  ([typestack/class-transformer#709](https://github.com/typestack/class-transformer/issues/709),
  [typestack/class-transformer#1164](https://github.com/typestack/class-transformer/issues/1164),
  [typestack/class-transformer#638](https://github.com/typestack/class-transformer/issues/638),
  [typestack/class-transformer#1730](https://github.com/typestack/class-transformer/issues/1730)). Before the upgrade,
  look at the exposed properties without a type of the classes that you transform with this option: `plainToInstance`
  now accepts whatever object a client sends for them, such as `{ "$gt": "" }` in the place of a string, and
  `instanceToPlain` writes what they hold whole, such as a model of a database library with all its fields. Give them a
  rule, a `@Type` or a `@Transform`.
- `instanceToPlain` writes what the `toJSON()` of a value returns when the class of the value has no decorators, such as
  the text of an `ObjectId` or of a `Decimal`. In 1.x it wrote the own properties of the value, or threw an error for
  some of them ([typestack/class-transformer#744](https://github.com/typestack/class-transformer/issues/744),
  [typestack/class-transformer#1101](https://github.com/typestack/class-transformer/issues/1101),
  [typestack/class-transformer#1285](https://github.com/typestack/class-transformer/issues/1285)). So the `toJSON()` of
  your own classes without decorators is now called, and a list of another library, such as the collection of an
  object-relational mapper, gives what its `toJSON()` makes of its items, which may be plain objects with the properties
  that their decorators exclude. Name the class of the items with `@Type`: the list then becomes an array of them, each
  written with its decorators.
- `plainToInstance` and `instanceToInstance` keep the value of a class without decorators as it is, the same reference.
  In 1.x they made a new instance, by the constructor of the class without arguments, which gave another value, such as
  a new `ObjectId`, or an error, such as those of `Decimal` and of `File`
  ([typestack/class-transformer#991](https://github.com/typestack/class-transformer/issues/991),
  [typestack/class-transformer#1023](https://github.com/typestack/class-transformer/issues/1023),
  [typestack/class-transformer#879](https://github.com/typestack/class-transformer/issues/879),
  [typestack/class-transformer#1165](https://github.com/typestack/class-transformer/issues/1165),
  [typestack/class-transformer#1050](https://github.com/typestack/class-transformer/issues/1050),
  [typestack/class-transformer#1829](https://github.com/typestack/class-transformer/issues/1829),
  [typestack/class-transformer#1826](https://github.com/typestack/class-transformer/issues/1826),
  [typestack/class-transformer#1443](https://github.com/typestack/class-transformer/issues/1443),
  [typestack/class-transformer#1178](https://github.com/typestack/class-transformer/issues/1178),
  [typestack/class-transformer#1825](https://github.com/typestack/class-transformer/issues/1825)). They still remake a
  value without a `toJSON()` that holds an instance of a class with decorators, and make an instance of the class that
  `@Type` names, but for `plainToInstance` when the value is one already. So a copy shares with the original the
  instances of your own classes without decorators that no `@Type` names. And it keeps a list of another library, and a
  value with a `toJSON()`, with all that they hold, the properties that decorators exclude included: send what
  `instanceToPlain` makes, never a copy.
- `plainToInstance` throws a `DiscriminatorError` for an object whose discriminator property has no name, or none of
  those listed, such as `shapes[1].kind must be one of the following values: circle, square`. In 1.x it made an instance
  of the class that the type function gives, which the validation could accept
  ([typestack/class-transformer#1762](https://github.com/typestack/class-transformer/issues/1762),
  [typestack/class-validator#2199](https://github.com/typestack/class-validator/issues/2199),
  [typestack/class-validator#1033](https://github.com/typestack/class-validator/issues/1033)). Answer 400 Bad Request to
  this error, as to a `MaxDepthExceededError`, or give the discriminator a `fallback`, such as `() => Shape`, the class
  of these objects.
- The type function of a `@Type` with a discriminator is not called. In 1.x it was, also for each element of a list,
  with the element as `object`: a function that chose the class so reads the element from `value`, without a
  discriminator.
- A discriminator with an empty `property` or an empty list of `subTypes`, or with a subtype that has no class or no
  name, throws a `TypeError`. In 1.x it had no effect, or made plain objects.
- Where `@Type` names a class, an instance of a subclass follows the decorators of the subclass in `instanceToPlain` and
  in `instanceToInstance`, whose copy keeps its class, and never shows a property that the class of `@Type` leaves out.
  In 1.x only the decorators of the class of `@Type` applied: the properties that the subclass excludes went out, its
  names and its types had no effect, and the copy was an instance of the class of `@Type`.
- A property keeps every `@Expose` given to it, such as one for each direction, or for some groups and some versions,
  each with its own name or path: a transformation uses the top one of those that apply. In 1.x the top one took the
  place of the others, so that the property had its own name, or was left out, where only the others applied
  ([typestack/class-transformer#378](https://github.com/typestack/class-transformer/issues/378),
  [typestack/class-transformer#1192](https://github.com/typestack/class-transformer/issues/1192),
  [typestack/class-transformer#121](https://github.com/typestack/class-transformer/issues/121),
  [typestack/class-transformer#1259](https://github.com/typestack/class-transformer/issues/1259)).
- `plainToInstance` drops the names that an `@Expose` of its direction gives and that it does not use, unless a property
  of the class has that name: also those of an ancestor whose `@Expose` a class replaces, and the keys that `toClass` of
  a naming policy turns into one. In 1.x it copied these two to the instance, as the keys that the class does not know.
- `@Expose({ name })` on a class throws a `TypeError` when the class is defined, as `@Expose({ path })` does. In 1.x the
  name had no effect there.
- The metadata storage answers what the decorators mean in a transformation, no longer how they were written:
  `defaultMetadataStorage` has `findPlainPlace`, `findDeclaredType`, `findDiscriminator`, `getExposedMetadatas` and
  `clear` only. `findPlainPlace` takes the place of `findExposeMetadata`, `findExposeMetadataByCustomName`,
  `findExcludeMetadata`, `getExcludedMetadatas`, `getExposedProperties`, `getExcludedProperties` and `getStrategy`;
  `findDeclaredType` and `findDiscriminator` take that of `findTypeMetadata`; and `findTransformMetadatas` is gone.
  `getExposedMetadatas` gives every `@Expose` of a property, not only one. In place of `addTypeMetadata`,
  `addTransformMetadata`, `addExposeMetadata` and `addExcludeMetadata`, call the decorator as a function:
  `Expose({ name: 'uid' })(User.prototype, 'id')`.
- The metadata that the copies of the library share has a new form, for the libraries that read or write it: a list of
  the entries of each class, under `Symbol.for('@kken94/class-transformer.metadata-storage.v2')` and, for standard
  decorators, `Symbol.for('@kken94/class-transformer.decorator-entries.v2')` (`ClassTransformerSharedData` and
  `DecoratorEntry`).
- The classes decorated with 1.x are not known to 2.0, nor those of 2.0 to 1.x. A transformation of 2.0 throws a
  `TypeError` that names the class when 1.x decorated it or one of its ancestors, since its `@Exclude()` would have no
  effect: use one version in a program, that of the libraries that depend on the package included.

### Added

- The `direction` option of `plainToInstance` and `plainToInstanceAsync`: with `'output'` they read what
  `instanceToPlain` wrote with the same options, under its names and paths and with its exclusions, such as a client
  that shares the classes of a server and reads its responses.
- The `groups`, `since` and `until` options of `@Exclude`, on properties and on classes, which leave a property out for
  some groups or in some versions
  ([typestack/class-transformer#202](https://github.com/typestack/class-transformer/issues/202),
  [typestack/class-transformer#614](https://github.com/typestack/class-transformer/issues/614)). The `ScopeOptions` type
  has the options that tell when `@Expose`, `@Exclude` and `@Transform` apply.
- `@Discriminator`, for the class that the others of a hierarchy extend: it says once which property of a plain object
  names the subclass to make, for `plainToInstance` with that class and for every property whose type is the class
  ([typestack/class-transformer#175](https://github.com/typestack/class-transformer/issues/175),
  [typestack/class-transformer#223](https://github.com/typestack/class-transformer/issues/223),
  [typestack/class-transformer#1788](https://github.com/typestack/class-transformer/issues/1788)). `plainToInstance`,
  `plainToInstanceAsync`, their methods of `ClassTransformer` and `@TransformPlainToInstance` take an abstract class,
  whose subclass the plain object names.
- `subTypes` as a function, which is called once, at the first use, for classes that are defined later or in modules
  that import each other ([typestack/class-transformer#770](https://github.com/typestack/class-transformer/issues/770),
  [typestack/class-transformer#1789](https://github.com/typestack/class-transformer/issues/1789)), and the `fallback` of
  a discriminator, the class of the objects whose name is missing or unknown.
- `DiscriminatorError`, exported from the package root, with the `path` that leads to the name in the plain object and
  the `names` that are accepted there.
- The `keepInstancesOf` option: every transformation leaves the instances of these classes as they are, such as each
  `ObjectId` and each `Timestamp` of the plain object that a database driver takes
  ([typestack/class-transformer#719](https://github.com/typestack/class-transformer/issues/719),
  [typestack/class-transformer#1054](https://github.com/typestack/class-transformer/issues/1054),
  [typestack/class-transformer#865](https://github.com/typestack/class-transformer/issues/865),
  [typestack/class-transformer#1148](https://github.com/typestack/class-transformer/issues/1148),
  [typestack/class-transformer#225](https://github.com/typestack/class-transformer/issues/225),
  [typestack/class-transformer#1161](https://github.com/typestack/class-transformer/issues/1161)).
- The `value` that the type function of `@Type` receives: a function that reads it is asked for each element of an
  array, a `Set`, a `Map` or a record, so that each can have a class of its own
  ([typestack/class-transformer#169](https://github.com/typestack/class-transformer/issues/169),
  [typestack/class-transformer#1520](https://github.com/typestack/class-transformer/issues/1520),
  [typestack/class-transformer#1749](https://github.com/typestack/class-transformer/issues/1749),
  [typestack/class-transformer#1831](https://github.com/typestack/class-transformer/issues/1831)).
- `defaultMetadataStorage.findDeclaredType` and `defaultMetadataStorage.findDiscriminator`, which tell the class that
  `@Type` names for a property, and how a value names its class, for the libraries that describe or check the plain
  objects. The `DeclaredType` and `ResolvedDiscriminator` types are their answers.
- The `DiscriminatorOptions`, `DiscriminatorSubType` and `ClassOnlyDecorator` types, and the type parameter of
  `AnyClass`, the type of the instances of the class.
- `defaultMetadataStorage.findPlainPlace`, which tells where a property of a class is in the plain objects of a
  transformation, by the rules that the transformations follow, or that they leave it out, for the libraries that
  describe or check the same objects. The `PlainPlace` type is its answer.

### Changed

- At a place with a discriminator, `instanceToPlain` writes an instance of a subclass that is not listed under the name
  of its nearest ancestor that is, and a plain object with the name that it holds. In 1.x both threw a `TypeError`.
  `plainToInstance` keeps the class of an instance that is listed, and `instanceToInstance` makes of a plain object an
  instance of the class that it names.
- `TypeHelpOptions.property` is a `string`, and `object` and `newObject` are always the objects that hold the property.
- The metadata of the decorators keeps no class alive: a program that makes decorated classes while it runs, such as
  those of a generic, can have them collected. In 1.x the storage kept every class decorated with
  `experimentalDecorators`.

### Fixed

- `instanceToPlain` writes the name that an instance holds when its class is listed under several names in a
  discriminator. In 1.x it wrote the first of them
  ([typestack/class-transformer#1861](https://github.com/typestack/class-transformer/issues/1861),
  [typestack/class-transformer#1866](https://github.com/typestack/class-transformer/issues/1866)).
- With `enableCircularCheck`, `instanceToPlain` leaves out an object being transformed that a `@Transform` function
  returns, as it does one that the property holds. In 1.x it transformed the object once more.
- An object given to a property with `@Type(() => BigInt)`, or declared as a `bigint` or a `symbol` with
  `enableImplicitConversion`, is transformed as one without a type. In 1.x `plainToInstance` threw the `TypeError` of
  `new BigInt()`.
- `instanceof MaxDepthExceededError` holds for the errors of the other build of the package, such as those that a
  CommonJS module gets from an ES module.
- A `Buffer` and other binary data given to a property with `collection: Object` are copied once. In 1.x they were
  copied twice.
- `plainToInstance` gives a value to every property that `@Expose` exposes under its name, each through its own `@Type`
  and `@Transform`. In 1.x only the first of them got it
  ([typestack/class-transformer#1503](https://github.com/typestack/class-transformer/issues/1503)). With a naming
  policy, such properties no longer throw a `TypeError`.
- `plainToInstance` fills a property that has the name of an `@Expose` that it does not use, such as one of another
  group. In 1.x it dropped the value.
- A property to which a class gives an `@Expose` for one direction keeps the `path` that an ancestor gives it for the
  other one. In 1.x the property was left out there.
- `plainToInstance` leaves alone a method, and a getter without a setter, that `@Expose({ path })` decorates, as it does
  those with a name. In 1.x it put the value of the plain object in the place of the method, and threw a `TypeError` for
  the getter.
- With a naming policy, a property that the transformation leaves out may have the plain name of another one. In 1.x
  `plainToInstance` threw a `TypeError`.
- With a naming policy and `ignoreDecorators`, `plainToInstance` reads each property of a class under its plain name
  only, as it does without `ignoreDecorators`. In 1.x it gave each key to the property that `toClass` names, so that
  `last_ip` did not fill `lastIP`, or left the key as it was without `toClass`; with `excludeExtraneousValues`, it read
  the properties under their names in the class.

## [1.1.0][v1.1.0] - 2026-12-22

This version takes the place of 1.0.0, which came out a few days before it and is deprecated on npm. For that reason
alone it is a minor version with breaking changes, the exception to the versioning rules of this file. Almost all of
them concern the subclasses of `Array`, `Set`, `Map`, `Date` and `URL`, and "Migrating from 1.0", at the end of this
section, has the steps.

### Breaking Changes

- `instanceToInstance` gives the copy of an instance of a subclass of `Array`, `Set` or `Map` the other own properties
  of the instance, after its elements or entries, transformed with the decorators of the subclass as those of any other
  instance are: `@Expose`, `@Exclude`, groups, versions, the strategy, `@Transform`, `@Type` and the circular check
  apply, and an object in one of them is a level of the `maxDepth` option. In 1.0 they kept what the constructor of the
  subclass, or `createInstance`, gave them. The indices of an array are its elements, never its properties. The copies
  of arrays, Sets and Maps themselves, `instanceToPlain`, and the collections that `plainToInstance` fills are
  unchanged.
- A date or a URL that is an instance of a subclass of `Date` or `URL` keeps its class and its own properties in
  `instanceToInstance`, and in `plainToInstance` where no `@Type` converts it, as the README said of a date given to a
  class of another kind. The copy is made by the constructor of its class, called with the time value or the `href`,
  never by `createInstance`, and a constructor that gives it another time value or `href` makes the transformation throw
  a `TypeError`. The own properties are transformed with the decorators of the class, which alone leave some out: the
  options that choose the properties of objects or name them do not apply. Such an instance counts as a level of the
  `maxDepth` option, as any object whose properties a transformation walks, so a depth that 1.0 accepted can throw a
  `MaxDepthExceededError`. In 1.0 the copy was a `Date` or a `URL` without the properties, as it still is in
  `instanceToPlain`, and with `@Type(() => Date)` or `@Type(() => URL)`.
- The subclasses of `Date` convert values as `Date` does, in `plainToInstance` and `instanceToInstance` with `@Type` and
  `targetMaps`, and in `plainToInstance` also with implicit conversion and as the class given to it: an RFC 3339
  date-time with an offset, or a finite number of milliseconds, becomes an instance of the subclass, made by its
  constructor with the time value; a date, an instance of `Date` or of any subclass of it, is copied into the subclass;
  a value of which the constructor makes an invalid date is not converted; and a plain object is copied as an object
  without a class. In 1.0 they left strings and numbers as they were, copied a date into a `Date`, and made of a plain
  object an instance of the subclass with the current time and the properties of the object; `plainToInstance` with a
  subclass of `Date` threw a `TypeError` on a value that is not an object.
- `instanceToPlain` makes no instances of the subclasses of `URL`, as it makes none of those of `Date`: with one of them
  given by `@Type` or `targetMaps`, a URL becomes a `URL`, and a string stays a string. In 1.0 both became an instance
  of the subclass, which `JSON.stringify` writes with the `toJSON` method of the subclass.
- The `ConversionTarget` type includes the subclasses of `Date`, which its static methods tell apart: `plainToInstance`
  with one of them takes values of any type and returns `unknown`, as with `Date`, instead of an instance of the
  subclass. A `ConversionTarget` that code has compared with `Date` can no longer be called with `new`: call
  `new Date()`.
- `instanceToInstance` and `instanceToInstanceAsync` return the type of the array they are given: a subclass of `Array`
  for an instance of it, and a tuple for a tuple, instead of an array of the elements.

### Fixed

- `instanceToInstance` copies a function that a property holds, such as the comparator that a constructor was given, as
  it is. In 1.0 it called the function, and the copy got what it returned.
- The copy of a date has the time of the date even when its class overrides `valueOf`, such as to give seconds. In 1.0
  it had the time that `valueOf` gave.
- With `experimentalDecorators`, the decorators of a property whose name is a number, such as `1`, apply. In 1.0 they
  did not: a plain object held such a property even with `@Exclude()`, and under both names with `@Expose({ name })`.
- An array with holes no longer gets as an element the value of a property whose name is a number but no index, such as
  `1.5`.
- The async functions set a property that holds an array or a Set in its place among the others, as the sync functions
  do. In 1.0 they set it after all the others: of two properties with the same `@Expose({ name })`, an array in the
  first took the place of the second in the plain object, and the setter of such a property was called last.

### Migrating from 1.0

1. Look at the properties that the subclasses of `Array`, `Set`, `Map`, `Date` and `URL` have besides their elements,
   their entries, their time value or their `href`: `instanceToInstance` now copies them, and so does `plainToInstance`
   those of an instance of a subclass of `Date` or `URL`. Give `@Exclude()` to a property that a copy must not take from
   the instance, such as a cache; to a read-only one, which the transformation cannot set, so it throws a `TypeError`;
   and to a link back to the object that holds the instance, which throws a `MaxDepthExceededError` unless the
   `enableCircularCheck` option is on.
2. Give the subclasses of `Date` and `URL` constructors that take a time value or a URL string as their first argument,
   as those of `Date` and `URL` do: the transformations call them to copy and to convert dates and URLs, without
   `createInstance`. The copy of an instance that has another time value or `href` than the instance throws a
   `TypeError`.
3. Where such a constructor takes something else, or freezes its instances, or where code expects a `Date` or a `URL`
   from an instance of a subclass, give `@Type(() => Date)` or `@Type(() => URL)` to the property: the copy is then a
   `Date` or a `URL`, as in 1.0. An instance given to the transformation itself, by itself or in an array, has no
   property to decorate: copy it with `new Date(value.getTime())` or `new URL(value.href)` instead.
4. Check the result of `plainToInstance` with a subclass of `Date`, as with `Date`: its type is `unknown`, and a value
   that it cannot convert comes back as it is.
5. Check the `@Transform` functions with `{ toClassOnly: true }` on the properties whose `@Type` gives a subclass of
   `Date`: they receive an instance of the subclass where they received a string or a number.
6. Where `@Type` gives a subclass of `URL` with a `toJSON` method of its own, `instanceToPlain` now makes a `URL`, whose
   JSON is its `href`. To keep the JSON of the subclass, call the method of the instance from a `@Transform` with
   `{ toPlainOnly: true }`, such as `({ obj, key }) => (obj[key] as Link).toJSON()`.
7. Where a value nests instances of the subclasses of `Date` or `URL`, or objects in the own properties of a collection,
   as deep as the `maxDepth` option allows, raise it: each is now a level.

A process can load 1.0 and 1.1 together, such as while the libraries that use them move one at a time: both keep the
metadata of the decorators in the same place and form, so each transforms the classes decorated through the other.

## [1.0.0][v1.0.0] - 2026-12-18

First release of the fork, published on npm as `@kken94/class-transformer`. It brings the library to current TypeScript
and Node.js: standard decorators, ESM and CommonJS builds, and the removal of the APIs deprecated in 0.5. See
[Migrating from 0.5](#migrating-from-05) below.

### Breaking Changes

- Node.js 22.12 or later is required, and TypeScript 5.2 or later for the type declarations. The code targets ES2022.
- The package declares its entry points in `exports`: an ESM build for `import` and a CommonJS build for `require`. Deep
  imports such as `class-transformer/cjs/storage` and `class-transformer/types/MetadataStorage` no longer resolve:
  import from the package root. The UMD bundle and the ES5 build are gone.
- The functions deprecated in 0.5 are removed: `classToPlain`, `plainToClass`, `classToPlainFromExist`,
  `plainToClassFromExist`, `classToClassFromExist`, `serialize`, `deserialize` and `deserializeArray`. The
  `ClassTransformer` class loses its methods of the same names.
- `TransformationType` is a constant object with a type of the same name, instead of an enum. Its names and values are
  the same; the reverse lookup, such as `TransformationType[0]`, is gone.
- The metadata of the decorators is kept as plain data on `globalThis` under
  `Symbol.for('@kken94/class-transformer.metadata-storage.v1')`, which replaces the storage that 0.5 kept in the module
  `class-transformer/cjs/storage`. (Upstream later moved that storage to a `classTransformerMetadataStorage` global,
  which no release of class-transformer has.) Each copy of the library, such as its ESM and its CommonJS build, has a
  `defaultMetadataStorage` of its own over that data: import it from the package root. A value under that key that is
  not data of this major version makes the library throw a `TypeError` when it loads.
- The types that held classes as `Function` now use `abstract new (...args: never[]) => unknown`, the `AnyClass` type:
  the `target` of the metadata interfaces, and the `target` and `properties` of `TargetMap`.
- `@Type()` without a type function throws a `TypeError` when the class is defined, unless TypeScript emits the declared
  type of the property (`experimentalDecorators` with `emitDecoratorMetadata`) and reflect-metadata is loaded.
- `@Expose`, `@Exclude`, `@Transform` and `@Type` throw a `TypeError` when the class is defined if they decorate a
  `static` member or a member named with a symbol. In 0.5 they had no effect there.
- The overloads of `instanceToPlain` and `instanceToInstance` give array types to arrays, as `plainToInstance` does, and
  the three functions take read-only arrays too.
- Every transformation stops at a nesting depth of 64 levels, the default of the new `maxDepth` option: a deeper value
  throws a `MaxDepthExceededError`, and so does a circular reference without `enableCircularCheck`. In 0.5 such values
  overflowed the stack, which a request body of a few kilobytes could do.
- `plainToInstance` to a class whose instances are objects throws a `TypeError` when the value is not an object, `null`
  or `undefined`, or is an array that holds such a value. In 0.5 it returned the value, typed as an instance. Its
  overloads, and the ones of `ClassTransformer.plainToInstance`, accept objects, arrays, `null` and `undefined` only,
  but for `String`, `Number`, `Boolean`, `Date`, `URL` and its subclasses, and `Buffer`, which still take values of any
  type. `@TransformPlainToInstance` follows the same rule
  ([typestack/class-transformer#325](https://github.com/typestack/class-transformer/issues/325)).
- `@Type(() => Buffer)` converts only strings, read as UTF-8, Buffers, typed arrays, `DataView`s, `ArrayBuffer`s, arrays
  of integers from 0 to 255 and the JSON form of a `Buffer`, and leaves any other value as it is. In 0.5 it passed every
  value to `Buffer.from`, which threw on numbers and allocated the `length` of any object. An array of bytes becomes one
  `Buffer`; the elements of any other array are converted one by one.
- With `exposeDefaultValues`, the `@Transform` functions of a property that the plain object lacks receive its
  initializer, or `undefined` without one. In 0.5 they did not run
  ([typestack/class-transformer#1330](https://github.com/typestack/class-transformer/issues/1330)).
- The conversions to `Boolean`, `Number`, `Date` and `String`, by `@Type`, by `enableImplicitConversion` and by
  `plainToInstance` with these classes, are strict: they convert a value that holds a boolean, a number, a date or a
  string without doubt, and leave any other value as it is, for the validation to reject. Booleans come from `true`,
  `false`, `1`, `0`, `'true'`, `'false'`, `'1'` and `'0'`; numbers from finite numbers and from strings that hold a
  finite decimal number; dates from date-times of RFC 3339 with an offset whose fields make a real date and time, from
  finite numbers and from `Date` objects; strings from strings, finite numbers, bigints and booleans. Any other object
  is transformed as without `@Type`, so a plain object is copied as an object without a class, and a `Date` or an
  instance of a class keeps its class. In 0.5 they called `Boolean()`, `Number()`, `new Date()` and `String()`, so that
  `'false'` became `true`, `''` became `0`, `'abc'` became `NaN`, `'2026-12-25'` a date at midnight UTC and a plain
  object `'[object Object]'`, and an object that `String()` cannot convert, such as the `{ "toString": null }` of a JSON
  body, made the transformation throw
  ([typestack/class-transformer#550](https://github.com/typestack/class-transformer/issues/550)).
- `@Type(() => URL)`, a property declared as a `URL` with `enableImplicitConversion`, and `plainToInstance` given `URL`,
  as with `Date`, convert a string that `URL.canParse` accepts without a base into a `URL` and copy a `URL`; a subclass
  of `URL` converts them into instances of itself. Any other value stays as it is, for the validation to reject, and any
  other object is transformed as without `@Type`. In 0.5 a string stayed a string, and an object made the transformation
  throw, since `new URL()` needs an argument.
- `@Exclude()` and `@Expose()` on a class set the strategy of its subclasses too: a class with neither takes the
  strategy of its nearest ancestor that has one, and the decorator of a class itself always wins. `getStrategy` of the
  metadata storage returns that strategy. In 0.5 the decorator applied to its class only, so that a subclass of a class
  with `@Exclude()` transformed every property that it did not exclude.
- `instanceToInstance` keeps the class of collections: a `Set` stays a `Set`, and an instance of a subclass of `Array`,
  `Set` or `Map` becomes a new instance of that subclass, made by the `createInstance` option, which must return a new,
  empty collection of that kind, or by its constructor without arguments, then emptied of the elements or entries that
  the constructor added. The copy holds only the copies of the elements and entries, and they are all that is copied:
  the other properties of the new instance keep what its constructor or `createInstance` gives them. In 0.5 a `Set` and
  an instance of a subclass of `Array` became arrays, and a `Map` held by a property became a `Map`, whatever its class.
- `instanceToInstance` keeps the names of the class for the properties renamed by `@Expose({ name })`, as it does for
  paths and naming policies. In 0.5 the copy held the value under the plain name, and the property of the class was left
  empty.
- The public types have no `any` left:
  - `TransformFnParams.value` is `unknown`, and `TransformFnParams.obj` is `Record<string, unknown>`: a `@Transform`
    function checks the value before using it.
  - `TypeHelpOptions.newObject` is `unknown`, and `TypeHelpOptions.object` is `Record<string, unknown>`. The type
    function of a `@Type` with a discriminator is no longer called for the elements of an array that are not objects,
    which stay as they are.
  - `instanceToPlain` returns `Record<string, unknown>`, or an array of them, instead of `Record<string, any>`.
  - `ClassConstructor<T>` is `new (...args: never[]) => T`, instead of taking `any[]` arguments.
  - `TypeHelpOptions.property` is `string | undefined`, instead of `string`: it is undefined for the elements of a
    collection whose `@Type` has a discriminator, so code that indexes an object with it checks it first.
  - The type function of `@Type`, `TypeFunction`, is `(options: TypeHelpOptions) => AnyClass`, instead of
    `(type?: TypeHelpOptions) => Function`: it returns a class, and so does the `typeFunction` of `TypeMetadata`.
  - In `DiscriminatorDescriptor`, the `name` of a subtype is `string | number`, and its `value` is
    `ClassConstructor<unknown>` instead of `ClassConstructor<any>`, so code that reads `name` as a string narrows it
    first ([typestack/class-transformer#1683](https://github.com/typestack/class-transformer/issues/1683)).
  - The decorators take accessors as `ClassAccessorDecoratorTarget<unknown, unknown>` and methods as
    `(this: never, ...args: never[]) => unknown` in their standard signatures.
- The overloads of `plainToInstance` and of `ClassTransformer.plainToInstance` lose the type parameter of the elements
  of an array. With `String`, `Number`, `Boolean`, `Date`, `URL` and its subclasses, and `Buffer` they return `unknown`,
  or `unknown[]`, since a value that these classes cannot convert comes back as it is. Given a value whose type includes
  `null` or `undefined`, they include it in the result type, since such a value comes back as it is.

### Added

- Support for standard decorators, from TypeScript 5.2, next to `experimentalDecorators`. Every decorator works in both;
  with standard decorators they also apply to `accessor` fields.
- The `collection` option of `@Type`, which gives the collection of a property: `Map`, `Set` or a subclass of `Array`.
  Standard decorators need it, since they come without the declared type of the property.
- `defaultMetadataStorage` and the `MetadataStorage` type are exported from the package root.
- `@TransformInstanceToPlain`, `@TransformInstanceToInstance` and `@TransformPlainToInstance` also decorate getters.
- The `maxDepth` option, and the `MaxDepthExceededError` it throws, exported from the package root.
- The `ConversionTarget` type: the built-in classes that `plainToInstance` converts primitive values into.
- `ClassTransformerSharedData` and `DecoratorEntry`, the documented shape of the metadata that class-transformer shares
  with other libraries, stable within 1.x.
- `findExposeMetadata` and `getStrategy` join the methods of the metadata storage that the README lists as stable.
- `collection: Object` in the options of `@Type`, for a property that holds a record, a plain object whose values all
  have the type: each value is transformed, in both directions
  ([typestack/class-transformer#31](https://github.com/typestack/class-transformer/issues/31)).
- `plainToInstanceAsync`, `instanceToPlainAsync` and `instanceToInstanceAsync`, also as methods of `ClassTransformer`,
  which wait for the promises held by the values and returned by `@Transform` functions, with a `signal` option that
  aborts them and that the `@Transform` functions receive. The `AsyncTransformOptions`, `PlatformAbortSignal` and
  `AbortSignalLike` types describe their options
  ([typestack/class-transformer#549](https://github.com/typestack/class-transformer/issues/549),
  [typestack/class-transformer#268](https://github.com/typestack/class-transformer/issues/268)).
- The `namingPolicy` option, the `NamingPolicy` type and `snakeCaseNaming`, which write the properties of classes under
  other names in plain objects, such as snake_case, and read them back
  ([typestack/class-transformer#286](https://github.com/typestack/class-transformer/issues/286)).
- The `path` option of `@Expose`, which reads a property from an object nested in the plain object and writes it back
  there ([typestack/class-transformer#195](https://github.com/typestack/class-transformer/issues/195)).
- The `createInstance` option, which makes the instances of the classes, for classes whose constructors need arguments,
  and the instances of the subclasses of `Array`, `Set` and `Map` that `plainToInstance` and `instanceToInstance` fill,
  which must be new, empty collections
  ([typestack/class-transformer#695](https://github.com/typestack/class-transformer/issues/695)).

### Changed

- reflect-metadata is optional. It is needed only with `experimentalDecorators` and `emitDecoratorMetadata`, for
  `@Type()` without a type function, for `enableImplicitConversion`, and to read `Map`, `Set` and subclasses of `Array`
  from the declared type. In 0.5 every `@Type` called `Reflect.getMetadata`, and failed without it.
- The ESM and CommonJS builds, and every other copy of this major version, share the metadata of the decorators, so
  classes decorated through one are known to the others, whichever copy loaded first.
- With `@Expose()` on the class, or on the ancestor it takes its strategy from, or `strategy: 'exposeAll'` given in the
  options, `excludeExtraneousValues` keeps the properties that the class declares instead of none
  ([typestack/class-transformer#740](https://github.com/typestack/class-transformer/issues/740)).
- A `@Transform` function that returns a promise throws a `TypeError` in the sync functions, unless the promise is the
  value it received: use the async functions.
- `plainToInstance` and `instanceToPlain` run about 1.3 to 2.3 times as fast as in 0.5.1 on the cases of
  `npm run bench`: each copy of the library resolves the metadata of a class once, and again only when the metadata
  changes.
- The root module re-exports the interfaces as types only, so the builds load no empty modules for them.
- The package ships no tests and no source maps.
- Development needs Node.js `^22.22.1 || >=24` and uses TypeScript 6.0, Jest 30, ESLint 10 with its recommended rules
  and the strict type-checked rules of typescript-eslint, Prettier 3, husky 9 and lint-staged 17. The tests run with
  both decorator implementations, in a random order and in a time zone behind UTC, and CI runs them on Node.js 22.12.0
  and on the newest 22, 24 and 26. CI also installs the packed package in an empty project, compiles the README examples
  against it with TypeScript 5.2, 6.0 and 7, and loads every entry on Node.js 22.12.0, Bun and Deno. Type tests check
  the public types with both decorator implementations, property tests with fast-check check the conversions and the
  round trips on generated values, and the tests cover every line and branch of the sources. `npm run bench` compares
  the speed of the build with the previous release, which it fetches from npm when it runs.
- Commits run secretlint, Prettier and ESLint on the staged files, and commitlint on the message. CI also audits the
  production dependencies and their licenses, checks the TSDoc comments with TypeDoc and the unused code with Knip,
  keeps the browser bundle and the tarball within a size budget, and lints the GitHub Actions files with actionlint and
  zizmor.
- Releases are published on npm from GitHub Actions with trusted publishing and provenance, from a tag that the
  maintainer signs with an SSH key of their GitHub account: the release workflow refuses any other tag. Each GitHub
  release carries the tarball, its SBOM in CycloneDX format and their SHA-256 checksums. The release and the package
  checks pack the tarball with one script, which leaves out of its package.json the install scripts, such as `prepare`,
  that npm warns about when the allowScripts of a project does not cover them: as in 0.5.1, the package has none.

### Fixed

- Typed arrays such as `Uint8Array`, `DataView` and `ArrayBuffer` are copied and keep their class, as `Buffer` already
  was. In 0.5 they became objects with numeric keys.
- Streams of Node.js and of the web are kept as they are. In 0.5 they were walked like objects, which crashed on a
  Node.js `Readable`.
- `MetadataStorage.clear()` also clears the metadata of `@Transform`.
- Maps keep every entry: keys named like members of `Map`, such as `size` and `get`
  ([typestack/class-transformer#1342](https://github.com/typestack/class-transformer/issues/1342)), and keys such as
  `constructor` and `__proto__`. `plainToInstance` also reads the entries of a `Map` given as a `Map`.
- The keys of a Map are data: each value is transformed as an element of an array is, and an entry named like a property
  of the class of the values no longer gets the `@Transform` of that property, so that a key of a JSON body can no
  longer make the transformation throw. A function held by an entry is kept as it is: in 0.5 `instanceToPlain` and
  `instanceToInstance` called the functions of a plain object given for a `Map`.
- A `@Type` with a discriminator and `collection: Map` gives each value of the Map the subtype that it names, as for
  arrays. In 0.5 it read the discriminator on the Map as a whole: the values kept the base class, the entry named like
  the discriminator property was dropped, and `instanceToPlain` threw.
- Plain objects keep the keys named like members of `Object.prototype`, such as `toString` and `valueOf`; only
  `__proto__` is left out of them, since it would set their prototype. Only an instance of a class keeps its methods and
  getters instead of the values of the plain object.
- `plainToInstance` applies the `groups`, `since` and `until` of an `@Expose` that renames a property. In 0.5 the
  renamed property was filled from the plain object whatever the groups and the version of the transformation, and also
  from the name of the property
  ([typestack/class-transformer#1832](https://github.com/typestack/class-transformer/issues/1832)). An `@Expose` with
  `toClassOnly` or `toPlainOnly` renames the property only in that direction: in 0.5 the name applied in both, and code
  that relied on it changes.
- A discriminator no longer changes the values given to the transformation. In 0.5 `plainToInstance` deleted the
  discriminator property from the plain object, so a second transformation of the same object picked the base class, and
  `instanceToPlain` wrote it on the instance, which failed on frozen instances
  ([typestack/class-transformer#239](https://github.com/typestack/class-transformer/issues/239),
  [typestack/class-transformer#944](https://github.com/typestack/class-transformer/issues/944)).
- A property whose class is `Array`, `Set` or one of their subclasses, given by `@Type`, `targetMaps` or the declared
  type, no longer makes a collection of an object that is not an array or a `Set`: `{ "4294967294": "x" }` became an
  array of 4294967295 elements.
- A `URL` is copied from its `href`, a `RegExp` from its source and flags, and the values of Temporal are kept as they
  are. In 0.5 `instanceToPlain` turned them into empty objects, and `instanceToInstance` turned `/a+/g` into `/(?:)/`
  ([typestack/class-transformer#1858](https://github.com/typestack/class-transformer/issues/1858)).
- An object that wraps a primitive, such as `new Number(5)` or `new String('ab')`, is copied with the primitive it
  holds. In 0.5 it was walked like an object: `new String('ab')` became an empty `String` with the keys `0` and `1`.
- With `enableImplicitConversion`, a property declared as an array, a `Set` or a subclass of `Array` gets that
  collection with its elements as they are. In 0.5 the collection class became the class of each element, which turned
  objects into arrays, and a `Set` stayed an array.
- A `Set` given for a property whose collection is a `Set`, or a subclass of `Set` or `Array`, fills that collection, as
  an array does. In 0.5 it became an array.
- `enableCircularCheck` also finds the circular references through arrays and Sets.
- `since` and `until` of 0 apply: in 0.5 they meant no bound
  ([typestack/class-transformer#1851](https://github.com/typestack/class-transformer/issues/1851)).
- A sparse array takes as long as its elements: in 0.5 the transformation walked each of its holes.
- The method decorators wait for an object with a `then` method only, as the rest of the library does: a function with a
  `then` method is a value like any other.
- A discriminator no longer fails on `null` elements and values.
- In class-to-plain transformations, an instance whose class is not among the subtypes of a discriminator throws a
  `TypeError` that names the class and the discriminator.
- Plain objects with a property named `constructor` no longer make the transformation fail, and keep the property. The
  class of an object is read from its prototype: an instance that holds such a property, as JSON can give it, keeps its
  class, its decorators and its subtype of a discriminator. In 0.5 the transformations read the class from that
  property.
- `targetMaps` names a property only with a key of its own: a property named like a member of `Object.prototype`, such
  as `constructor` or `toString`, no longer takes that member for its class.
- `ignoreDecorators` also ignores `@Exclude()` and `@Expose()` on a class, and the strategy that a subclass takes from
  its ancestors, so that it copies every property, as documented. In 0.5 the strategy of the class still applied, so
  that a class with `@Exclude()` copied none of its properties, and code that relied on it changes.
- `plainToInstance` given a `Map` with `Map`, or a `Set` with `Set`, or with a subclass of them, returns a new instance
  of that class that holds only the entries or the elements of the value, transformed as those of a property that holds
  one. In 0.5 the `Map` came back empty, and the `Set` became an array.
- The instance of a subclass of `Array`, `Set` or `Map` that `plainToInstance` makes for a property holds only the
  transformed elements or entries of the plain value: the ones that its constructor adds are removed before the
  transformation fills it. In 0.5 they stayed next to the transformed ones, and code that relied on it changes.
- A getter is read once per transformation.
- The method decorators work on getters with `experimentalDecorators`: in 0.5 they failed when the class was defined.
- An error thrown while transforming the value of a promise rejects the promise returned for it. In 0.5 that promise
  never settled.
- In the sync functions, a promise held by a property whose `@Type` gives `String`, `Number`, `Boolean`, `Date`,
  `Buffer`, a `Map` or a discriminator becomes a promise of the converted value, as with any other type. In 0.5 `String`
  gave `'[object Promise]'`, `Number` gave `NaN`, `Boolean` gave `true` and `Date` an invalid date, a `Map` became an
  instance of the class of its values, a discriminator picked the base class, and `instanceToPlain` threw on a promise
  with a discriminator.
- `plainToInstance` skips the getters without a setter that a class inherits, as it skips its own. In 0.5 a plain value
  for such a getter threw a `TypeError`
  ([typestack/class-transformer#1258](https://github.com/typestack/class-transformer/issues/1258)).
- The test file `utils/get-global.util.spect` is no longer shipped.

### Migrating from 0.5

1. Install `@kken94/class-transformer` in place of `class-transformer`, and change your imports from `class-transformer`
   to `@kken94/class-transformer`. Libraries built on the original package keep using it: see
   [Installation](README.md#installation).
2. Replace the removed functions:

   | 0.5                                      | 1.0                                                                                   |
   | ---------------------------------------- | ------------------------------------------------------------------------------------- |
   | `plainToClass(cls, plain)`               | `plainToInstance(cls, plain)`                                                         |
   | `classToPlain(object)`                   | `instanceToPlain(object)`                                                             |
   | `serialize(object)`                      | `JSON.stringify(instanceToPlain(object))`                                             |
   | `deserialize(cls, json)`                 | `plainToInstance(cls, JSON.parse(json) as object)`                                    |
   | `deserializeArray(cls, json)`            | `plainToInstance(cls, JSON.parse(json) as unknown[])`                                 |
   | `plainToClassFromExist(instance, plain)` | field initializers, with `plainToInstance(cls, plain, { exposeDefaultValues: true })` |
   | `classToPlainFromExist(object, plain)`   | `Object.assign(plain, instanceToPlain(object))`                                       |
   | `classToClassFromExist(object, target)`  | `Object.assign(target, instanceToInstance(object))`                                   |

3. Import everything from the package root: `import { defaultMetadataStorage } from '@kken94/class-transformer'`
   replaces `require('class-transformer/cjs/storage')`.
4. Replace reverse lookups of `TransformationType`, such as `TransformationType[type]`, with comparisons to its values.
5. Give a type function to every `@Type()` that has none, unless you load reflect-metadata with `emitDecoratorMetadata`.
6. To move to standard decorators, remove `experimentalDecorators` and `emitDecoratorMetadata` from `tsconfig.json`, and
   give `Map`, `Set` and subclasses of `Array` with the `collection` option of `@Type`. `enableImplicitConversion` has
   no effect there.
7. Where the values come from clients, answer `MaxDepthExceededError` as a client error. For data nested deeper than 64
   levels, raise the `maxDepth` option.
8. Narrow a value of type `unknown` to an object before `plainToInstance` to a class of yours, and catch its `TypeError`
   where the value may be a string, a number or another primitive.
9. For a `Buffer` sent as a string in base64 or hex, replace `@Type(() => Buffer)` with a `@Transform` that calls
   `Buffer.from(value, 'base64')` or `Buffer.from(value, 'hex')`.
10. Send dates as RFC 3339 date-times with an offset, such as `2026-12-16T10:00:00Z`, and booleans, numbers, strings and
    URLs as the README lists them: other values now reach the validation unconverted, such as an object given to
    `@Type(() => String)`. To accept dates without a time, such as `2026-12-25`, convert them with a `@Transform`, as
    the README shows.
11. Check the `value` of a `@Transform` function, and the values of what `instanceToPlain` returns, before using them:
    their type is `unknown`. Where `plainToInstance` converts to a built-in class, check the result too.
12. Move the `@Transform` functions that return promises to `plainToInstanceAsync`, `instanceToPlainAsync` and
    `instanceToInstanceAsync`, which wait for them.
13. With `@Expose()` on a class and `excludeExtraneousValues`, check that the class declares only the properties you
    want: they are now kept.
14. Subclasses now take the strategy of their nearest ancestor with `@Exclude()` or `@Expose()`: give `@Expose()` to a
    subclass of a class with `@Exclude()` that must transform every property, and check the subclasses of a class with
    `@Expose()`, which no longer follow a `strategy: 'excludeAll'` given in the options.
15. Where code reads the copies that `instanceToInstance` makes of Sets and of subclasses of `Array`, `Set` and `Map`,
    expect their class: they are no longer arrays and Maps. With the `createInstance` option, which `plainToInstance`
    and `instanceToInstance` call for such subclasses, return a new, empty instance of the subclass, or a new, empty
    array, `Set` or `Map` of its kind, with the other properties that the collection needs: only the elements and
    entries are added. Where the constructor of such a subclass adds elements or entries that the result of
    `plainToInstance` must hold, add them after the transformation, which now removes them.
16. Where code reads a property renamed by `@Expose({ name })` on a copy that `instanceToInstance` makes, read it under
    the name of the class.

## [0.5.1][v0.5.1] [BREAKING CHANGE] - 2021-11-22

### Changed

- re-added accidentally removed deprecated function names `classToPlain` and `plainToClass`

## [0.5.0][v0.5.0] [BREAKING CHANGE] - 2021-11-20

> **NOTE:** This version fixes a security vulnerability allowing denial of service attacks with a specially crafted
> request payload. Please update as soon as possible.

### Breaking Changes

See the breaking changes from `0.4.1` release. It was accidentally released as patch version.

## [0.4.1][v0.4.1] [BREAKING CHANGE] - 2021-11-20

> **NOTE:** This version fixes a security vulnerability allowing denial of service attacks with a specially crafted
> request payload. Please update as soon as possible.

### Breaking Changes

**Exported functions has been renamed** Some of the exported functions has been renamed to better reflect what they are
doing.

- `classToPlain` -> `instanceToPlain`
- `plainToClass` -> `plainToInstance`
- `classToClass` -> `instanceToInstance`

### Fixed

- prevent unhandled error in `plaintToclass` when union-type member is undefined
- fixed a scenario when a specially crafted JS object would be parsed to Array

### Changed

- various dev-dependencies updated

## [0.4.0][v0.4.0] [BREAKING CHANGE] - 2021-02-14

### Breaking Changes

See the breaking changes from `0.3.2` release. It was accidentally released as patch version.

### Added

- add option to ignore unset properties
- `group` information is exposed in the `@Transform` handler
- transformation options are exposed in the `@Transform` handler

### Fixed

- fixed TypeError when `discriminator.subTypes` is not defined

### Changed

- various dev-dependencies has been updated

## [0.3.2][v0.3.2] [BREAKING CHANGE] - 2021-01-14

### Breaking Changes

**Signature change for `@Transform` decorator** From this version the `@Transform` decorator receives the transformation
parameters in a a wrapper object. You need to destructure the values you are interested in.

Old way:

```ts
@Transform((value, obj, type) => /* Do some stuff with value here. */)
```

New way with wrapper object:

```ts
@Transform(({ value, key, obj, type }) => /* Do some stuff with value here. */)
```

### Added

- `exposeDefaultValues` option has been added, when enabled properties will use their default values when no value is
  present for the property
- the name of the currently transformed parameter is exposed in the `@Transform` decorator

### Fixed

- fixed an issue with transforming `Map` (#319)
- fixed an issue with sourcemap generation (#472)

### Changed

- various internal refactors
- various changes to the project tooling
- various dev-dependencies has been updated

## [0.3.1][v0.3.1] - 2020-07-29

### Added

- table of content added to readme

### Changed

- moved from Mocha to Jest
- added Prettier for code formatting
- added Eslint for linting
- updated CI configuration
- removed some unused dev dependencies
- updated dependencies to latest version

### Fixed

- circular dependency fixed
- dev dependencies removed from package.json before publishing (no more security warnings)
- transformer order is deterministic now (#231)
- fix prototype pollution issue (#367)
- various fixes in documentation

## [0.2.3][v0.2.3] [BREAKING CHANGE]

### Changed

- `enableImplicitConversion` has been added and imlplicit value conversion is disabled by default.
- reverted #234 - fix: write properties with defined default values on prototype which broke the `@Exclude` decorator.

## [0.2.2][v0.2.2] [BREAKING CHANGE]

> **NOTE:** This version is deprecated.

This version has introduced a breaking-change when this library is used with class-validator. See #257 for details.

### Added

- implicity type conversion between values.

## [0.2.1][v0.2.1]

> **NOTE:** This version is deprecated.

### Added

- add option to strip unkown properties via using the `excludeExtraneousValues` option

## [0.2.0][v0.2.0] [BREAKING CHANGE]

### Added

- add documentation for using `Set`s and `Map`s
- add opotion to pass a discriminator function to convert values into different types based on custom conditions
- added support for polymorphism based on a named type property

### Fixed

- fix bug when transforming `null` values as primitives

## 0.1.10

### Fixed

- improve MetadataStorage perf by changing from Arrays to ES6 Maps by @sheiidan
- fixed getAncestor issue with unknown nested properties by @247GradLabs

## 0.1.9

### Fixed

- objects with `null` prototype are converted properly now
- objects with unknown non primitive properties are converted properly now
- corrected a typo in the README.md
- fixed the deserialize example in the README.md

## 0.1.4

### Added

- added `TransformClassToPlain` and `TransformClassToClass` decorators

## 0.1.0

### Added

- renamed library from `constructor-utils` to `class-transformer`
- completely renamed most of names
- renamed all main methods: `plainToConstructor` now is `plainToClass` and `constructorToPlain` is `classToPlain`, etc.
- `plainToConstructorArray` method removed - now `plainToClass` handles it
- `@Skip()` decorator renamed to `@Exclude()`
- added `@Expose` decorator
- added lot of new options: groups, versioning, custom names, etc.
- methods and getters that should be exposed must be decorated with `@Expose` decorator
- added `excludedPrefix` to class transform options that allows exclude properties that start with one of the given
  prefix

## 0.0.22

### Fixed

- fixed array with primitive types being converted

## 0.0.18-0.0.21

### Fixed

- fixed bugs when getters are not converted with es6 target

## 0.0.17

### Fixed

- fixed issue #4
- added type guessing during transformation from constructor to plain object
- added sample with generics

## 0.0.16

### Changed

- renamed `constructor-utils/constructor-utils` to `constructor-utils` package namespace

## 0.0.15

### Removed

- removed code mappings from package

## 0.0.14

### Removed

- removed `import "reflect-metadata"` from source code. Now reflect metadata should be included like any other shims.

## 0.0.13

### Changed

- Library has changed its name from `serializer.ts` to `constructor-utils`.
- Added `constructor-utils` namespace.

[unreleased]: https://github.com/kKen94/class-transformer/commits/develop
[v1.1.0]: https://github.com/kKen94/class-transformer/releases/tag/v1.1.0
[v1.0.0]: https://github.com/kKen94/class-transformer/releases/tag/v1.0.0
[v0.5.1]: https://github.com/typestack/class-transformer/compare/v0.5.0...v0.5.1
[v0.5.0]: https://github.com/typestack/class-transformer/compare/v0.4.1...v0.5.0
[v0.4.1]: https://github.com/typestack/class-transformer/compare/v0.4.0...v0.4.1
[v0.4.0]: https://github.com/typestack/class-transformer/compare/v0.3.2...v0.4.0
[v0.3.2]: https://github.com/typestack/class-transformer/compare/v0.3.1...v0.3.2
[v0.3.1]: https://github.com/typestack/class-transformer/compare/v0.2.3...v0.3.1
[v0.2.3]: https://github.com/typestack/class-transformer/compare/v0.2.2...v0.2.3
[v0.2.2]: https://github.com/typestack/class-transformer/compare/v0.2.1...v0.2.2
[v0.2.1]: https://github.com/typestack/class-transformer/compare/v0.2.0...v0.2.1
[v0.2.0]: https://github.com/typestack/class-transformer/compare/v0.1.10...v0.2.0
[keep-a-changelog]: https://keepachangelog.com/en/1.1.0/
[semver]: https://semver.org/spec/v2.0.0.html
