# Changelog

_This changelog follows the [keep a changelog][keep-a-changelog]_ format to maintain a human readable changelog.

### [1.0.0][v1.0.0] [BREAKING CHANGE] - unreleased

First release of the fork, published on npm as `@kken94/class-transformer`. It brings the library to current
TypeScript and Node.js: standard decorators, ESM and CommonJS builds, and the removal of the APIs deprecated in 0.5.
See [Migrating from 0.5](#migrating-from-05) below.

#### Breaking Changes

- Node.js 22.12 or later is required, and TypeScript 5.2 or later for the type declarations. The code targets ES2022.
- The package declares its entry points in `exports`: an ESM build for `import` and a CommonJS build for `require`.
  Deep imports such as `class-transformer/cjs/storage` and `class-transformer/types/MetadataStorage` no longer
  resolve: import from the package root.
  The UMD bundle and the ES5 build are gone.
- The functions deprecated in 0.5 are removed: `classToPlain`, `plainToClass`, `classToPlainFromExist`,
  `plainToClassFromExist`, `classToClassFromExist`, `serialize`, `deserialize` and `deserializeArray`. The
  `ClassTransformer` class loses its methods of the same names.
- `TransformationType` is a constant object with a type of the same name, instead of an enum. Its names and values
  are the same; the reverse lookup, such as `TransformationType[0]`, is gone.
- The metadata storage is kept on `globalThis` under `Symbol.for('@kken94/class-transformer.metadata-storage.v1')`, instead
  of the `classTransformerMetadataStorage` property. Import `defaultMetadataStorage` from the package root instead.
- The types that held classes as `Function` now use `abstract new (...args: any[]) => unknown`: the `target` of the
  metadata interfaces, and the `target` and `properties` of `TargetMap`.
- `@Type()` without a type function throws a `TypeError` when the class is defined, unless TypeScript emits the
  declared type of the property (`experimentalDecorators` with `emitDecoratorMetadata`) and reflect-metadata is
  loaded.
- `@Expose`, `@Exclude`, `@Transform` and `@Type` throw a `TypeError` when the class is defined if they decorate
  a `static` member or a member named with a symbol. In 0.5 they had no effect there.
- The overloads of `instanceToPlain` and `instanceToInstance` give array types to arrays, as `plainToInstance` does.

#### Added

- Support for standard decorators, from TypeScript 5.2, next to `experimentalDecorators`. Every decorator works in
  both; with standard decorators they also apply to `accessor` fields.
- The `collection` option of `@Type`, which gives the collection of a property: `Map`, `Set` or a subclass of
  `Array`. Standard decorators need it, since they come without the declared type of the property.
- `defaultMetadataStorage` and the `MetadataStorage` type are exported from the package root.
- `@TransformInstanceToPlain`, `@TransformInstanceToInstance` and `@TransformPlainToInstance` also decorate getters.

#### Changed

- reflect-metadata is optional. It is needed only with `experimentalDecorators` and `emitDecoratorMetadata`, for
  `@Type()` without a type function, for `enableImplicitConversion`, and to read `Map`, `Set` and subclasses of
  `Array` from the declared type. In 0.5 every `@Type` called `Reflect.getMetadata`, and failed without it.
- The ESM and CommonJS builds share the metadata storage, so classes decorated through one build are known to the
  other.
- The package ships no tests and no source maps.
- Development needs Node.js `^22.22.1 || >=24` and uses TypeScript 6.0, Jest 30, ESLint 10 with the strict
  type-checked rules of typescript-eslint, Prettier 3, husky 9 and lint-staged 17. The tests run with both decorator
  implementations, and CI runs on Node.js 22, 24 and 26.
- Releases are published from GitHub Actions with npm trusted publishing.

#### Fixed

- Typed arrays such as `Uint8Array`, `DataView` and `ArrayBuffer` are copied and keep their class, as `Buffer`
  already was. In 0.5 they became objects with numeric keys.
- Streams of Node.js and of the web are kept as they are. In 0.5 they were walked like objects, which crashed on a
  Node.js `Readable`.
- `MetadataStorage.clear()` also clears the metadata of `@Transform`.
- Map keys named like members of `Map`, such as `size` and `get`, are kept
  ([typestack#1342](https://github.com/typestack/class-transformer/issues/1342)).
- A discriminator no longer fails on `null` elements and values.
- In class-to-plain transformations, an instance whose class is not among the subtypes of a discriminator throws a
  `TypeError` that names the class and the discriminator.
- Plain objects with a property named `constructor` no longer make the transformation fail.
- A getter is read once per transformation.
- The method decorators work on getters with `experimentalDecorators`: in 0.5 they failed when the class was defined.
- An error thrown while transforming the value of a promise rejects the promise returned for it. In 0.5 that promise
  never settled.
- The test file `utils/get-global.util.spect` is no longer shipped.

#### Migrating from 0.5

1. Install `@kken94/class-transformer` in place of `class-transformer`, and change your imports from
   `class-transformer` to `@kken94/class-transformer`. Libraries built on the original package keep using it: see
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

3. Import everything from the package root: `import { defaultMetadataStorage } from '@kken94/class-transformer'` replaces
   `require('class-transformer/cjs/storage')`, and the `classTransformerMetadataStorage` global.
4. Replace reverse lookups of `TransformationType`, such as `TransformationType[type]`, with comparisons to its
   values.
5. Give a type function to every `@Type()` that has none, unless you load reflect-metadata with
   `emitDecoratorMetadata`.
6. To move to standard decorators, remove `experimentalDecorators` and `emitDecoratorMetadata` from `tsconfig.json`,
   and give `Map`, `Set` and subclasses of `Array` with the `collection` option of `@Type`. `enableImplicitConversion`
   has no effect there.

### [0.5.1][v0.5.1] [BREAKING CHANGE] - 2021-11-22

#### Changed

- re-added accidentally removed deprecated function names `classToPlain` and `plainToClass`

### [0.5.0][v0.5.0] [BREAKING CHANGE] - 2021-11-20

> **NOTE:** This version fixes a security vulnerability allowing denial of service attacks with a specially crafted request payload. Please update as soon as possible.

#### Breaking Changes

See the breaking changes from `0.4.1` release. It was accidentally released as patch version.

### [0.4.1][v0.4.1] [BREAKING CHANGE] - 2021-11-20

> **NOTE:** This version fixes a security vulnerability allowing denial of service attacks with a specially crafted request payload. Please update as soon as possible.

#### Breaking Changes

**Exported functions has been renamed**
Some of the exported functions has been renamed to better reflect what they are doing.

- `classToPlain` -> `instanceToPlain`
- `plainToClass` -> `plainToInstance`
- `classToClass` -> `instanceToInstance`

#### Fixed

- prevent unhandled error in `plaintToclass` when union-type member is undefined
- fixed a scenario when a specially crafted JS object would be parsed to Array

#### Changed

- various dev-dependencies updated

### [0.4.0][v0.4.0] [BREAKING CHANGE] - 2021-02-14

#### Breaking Changes

See the breaking changes from `0.3.2` release. It was accidentally released as patch version.

#### Added

- add option to ignore unset properties
- `group` information is exposed in the `@Transform` handler
- transformation options are exposed in the `@Transform` handler

#### Fixed

- fixed TypeError when `discriminator.subTypes` is not defined

#### Changed

- various dev-dependencies has been updated

### [0.3.2][v0.3.2] [BREAKING CHANGE] - 2021-01-14

#### Breaking Changes

**Signature change for `@Transform` decorator**
From this version the `@Transform` decorator receives the transformation parameters in a a wrapper object. You need to
destructure the values you are interested in.

Old way:

```ts
@Transform((value, obj, type) => /* Do some stuff with value here. */)
```

New way with wrapper object:

```ts
@Transform(({ value, key, obj, type }) => /* Do some stuff with value here. */)
```

#### Added

- `exposeDefaultValues` option has been added, when enabled properties will use their default values when no value is present for the property
- the name of the currently transformed parameter is exposed in the `@Transform` decorator

#### Fixed

- fixed an issue with transforming `Map` (#319)
- fixed an issue with sourcemap generation (#472)

#### Changed

- various internal refactors
- various changes to the project tooling
- various dev-dependencies has been updated

### [0.3.1][v0.3.1] - 2020-07-29

#### Added

- table of content added to readme

#### Changed

- moved from Mocha to Jest
- added Prettier for code formatting
- added Eslint for linting
- updated CI configuration
- removed some unused dev dependencies
- updated dependencies to latest version

#### Fixed

- circular dependency fixed
- dev dependencies removed from package.json before publishing (no more security warnings)
- transformer order is deterministic now (#231)
- fix prototype pollution issue (#367)
- various fixes in documentation

### [0.2.3][v0.2.3] [BREAKING CHANGE]

#### Changed

- `enableImplicitConversion` has been added and imlplicit value conversion is disabled by default.
- reverted #234 - fix: write properties with defined default values on prototype which broke the `@Exclude` decorator.

### [0.2.2][v0.2.2] [BREAKING CHANGE]

> **NOTE:** This version is deprecated.

This version has introduced a breaking-change when this library is used with class-validator. See #257 for details.

#### Added

- implicity type conversion between values.

### [0.2.1][v0.2.1]

> **NOTE:** This version is deprecated.

#### Added

- add option to strip unkown properties via using the `excludeExtraneousValues` option

### [0.2.0][v0.2.0] [BREAKING CHANGE]

#### Added

- add documentation for using `Set`s and `Map`s
- add opotion to pass a discriminator function to convert values into different types based on custom conditions
- added support for polymorphism based on a named type property

#### Fixed

- fix bug when transforming `null` values as primitives

### 0.1.10

#### Fixed

- improve MetadataStorage perf by changing from Arrays to ES6 Maps by @sheiidan
- fixed getAncestor issue with unknown nested properties by @247GradLabs

### 0.1.9

#### Fixed

- objects with `null` prototype are converted properly now
- objects with unknown non primitive properties are converted properly now
- corrected a typo in the README.md
- fixed the deserialize example in the README.md

### 0.1.4

#### Added

- added `TransformClassToPlain` and `TransformClassToClass` decorators

### 0.1.0

#### Added

- renamed library from `constructor-utils` to `class-transformer`
- completely renamed most of names
- renamed all main methods: `plainToConstructor` now is `plainToClass` and `constructorToPlain` is `classToPlain`, etc.
- `plainToConstructorArray` method removed - now `plainToClass` handles it
- `@Skip()` decorator renamed to `@Exclude()`
- added `@Expose` decorator
- added lot of new options: groups, versioning, custom names, etc.
- methods and getters that should be exposed must be decorated with `@Expose` decorator
- added `excludedPrefix` to class transform options that allows exclude properties that start with one of the given prefix

### 0.0.22

#### Fixed

- fixed array with primitive types being converted

### 0.0.18-0.0.21

#### Fixed

- fixed bugs when getters are not converted with es6 target

### 0.0.17

#### Fixed

- fixed issue #4
- added type guessing during transformation from constructor to plain object
- added sample with generics

### 0.0.16

#### Changed

- renamed `constructor-utils/constructor-utils` to `constructor-utils` package namespace

### 0.0.15

#### Removed

- removed code mappings from package

### 0.0.14

#### Removed

- removed `import "reflect-metadata"` from source code. Now reflect metadata should be included like any other shims.

### 0.0.13

#### Changed

- Library has changed its name from `serializer.ts` to `constructor-utils`.
- Added `constructor-utils` namespace.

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
[keep-a-changelog]: https://keepachangelog.com/en/1.0.0/
