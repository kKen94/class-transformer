# Setup

What the package needs, the compiler settings for the two kinds of decorators of TypeScript, and what each compiler
supports. To install it, see the [README](../README.md#install); to move from another version, the
[migration guide](../MIGRATION.md).

## Requirements

- Node.js 22.12 or later, or a browser through a bundler. The code targets ES2022.
- TypeScript 5.2 or later, for the type declarations.
- No other package. reflect-metadata is needed only for [three features](#what-needs-reflect-metadata).

## Standard decorators and experimentalDecorators

TypeScript has two kinds of decorators, and every decorator of this package works with both.

**`experimentalDecorators`** is the earlier kind, which NestJS, TypeORM and routing-controllers use:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "strict": true,
    "experimentalDecorators": true,
    "emitDecoratorMetadata": true
  }
}
```

`emitDecoratorMetadata` records the declared type of each decorated property. It is optional here.

**Standard decorators** are the default since TypeScript 5.0, and need no setting. This package needs TypeScript 5.2 or
later, which gives decorators their metadata:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "strict": true
  }
}
```

The decorators apply to public instance members. On a `#private` member, a `static` member or a member named with a
symbol they throw an error when the class is defined.

### What needs reflect-metadata

Three features read the declared type of a property. Only `experimentalDecorators` can give it, with
`emitDecoratorMetadata` and reflect-metadata:

| Feature                                                                           | Without the declared type                 |
| --------------------------------------------------------------------------------- | ----------------------------------------- |
| `@Type()` without a type function                                                 | throws an error when the class is defined |
| [`enableImplicitConversion`](values.md#implicit-type-conversion)                  | has no effect                             |
| `Set`, `Map` and subclasses of `Array` recognized without the `collection` option | the property holds an array or an object  |

To use them, install reflect-metadata and import it once, before the decorated classes are loaded:

```bash
npm install reflect-metadata
```

```typescript
import 'reflect-metadata';
```

You can do without it in every project: give each `@Type` a type function, such as `@Type(() => Photo)`, and the
[`collection` option](nested-objects.md#arrays-sets-maps-and-records) where the property holds a `Set`, a `Map` or a
subclass of `Array`.

### Fields and `strictPropertyInitialization`

The examples of these guides declare their fields with `!`, such as `id!: number`. With `strictPropertyInitialization`,
which `strict` turns on, it tells TypeScript that something other than the constructor sets the field: here the
transformation. What a field without a value becomes is in [Class fields](values.md#class-fields).

## Compilers and runtimes

Decorators run in the JavaScript that a compiler emits for them, and the compilers differ:

| Compiler                                 | `experimentalDecorators`             | Declared types                               |
| ---------------------------------------- | ------------------------------------ | -------------------------------------------- |
| `tsc`                                    | with the setting of that name        | with `emitDecoratorMetadata`                 |
| swc                                      | with `legacyDecorator`               | with `decoratorMetadata`                     |
| esbuild, and tools built on it, like tsx | with the setting of that name        | never: give a type function and `collection` |
| the type stripping of Node.js            | never: a decorated class is an error | never                                        |

`tsc` and esbuild compile standard decorators too. They follow the TC39 proposals for decorators and for decorator
metadata, at Stage 2.7 in December 2026: what TypeScript emits for them may change before they become part of
JavaScript.

## Several copies of the library

The package has an ESM build for `import` and a CommonJS build for `require`. Both builds, and every other copy of
version 2 loaded in the process, share the metadata of the decorators: a class decorated through one is known to the
others (see [Data shared with other libraries](metadata.md#data-shared-with-other-libraries)).

Version 1.x keeps its metadata elsewhere. A transformation of version 2 that meets a class decorated with 1.x throws a
`TypeError` that names the class, rather than ignore its `@Exclude()`. Use one version in a program:

```bash
npm ls @kken94/class-transformer
```

## Libraries built on the original package

Libraries such as routing-controllers 0.11 and class-validator-jsonschema 5 depend on `class-transformer` by its name.
npm then installs it next to this package, and the two keep their metadata apart: such a library does not see the
decorators of this one. Take their forks instead:

| In place of                | Use                                                                                                              |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| routing-controllers        | [`@kken94/routing-controllers`](https://github.com/kKen94/routing-controllers)                                   |
| class-validator-jsonschema | [`@kken94/class-validator/json-schema`](https://github.com/kKen94/class-validator/blob/main/docs/json-schema.md) |
| the mapped types of NestJS | [those of `@kken94/class-validator`](#the-mapped-types-of-nestjs)                                                |

The original class-validator does not depend on class-transformer, and validates the instances that this package makes.

The `ValidationPipe` and the `ClassSerializerInterceptor` of NestJS take the packages that you give them: see
[With NestJS](../README.md#with-nestjs).

### The mapped types of NestJS

`PartialType`, `PickType`, `OmitType` and `IntersectionType` of `@nestjs/mapped-types` load the original package by its
name, and so do those of `@nestjs/swagger`, which are built on them. The class that they make has none of the decorators
of this package, and nothing says so: `@Type` converts no value, and what `@Exclude()` hides goes out.

With `@kken94/class-validator`, import them from there:

```typescript
import { Exclude, Type } from '@kken94/class-transformer';
import { PartialType } from '@kken94/class-validator/mapped-types';

class CreateEvent {
  @Type(() => Date)
  at!: Date;

  @Exclude({ toPlainOnly: true })
  secret!: string;
}

class UpdateEvent extends PartialType(CreateEvent) {}
```

They do not copy the `@ApiProperty()` of `@nestjs/swagger`: write it again where the OpenAPI document needs it.

With the original class-validator, keep the mapped types of NestJS, which copy its rules, and write the decorators of
this package again in the new class:

<!-- not compiled: it needs @nestjs/mapped-types, and the class of the example above -->

```typescript
class UpdateEvent extends PartialType(CreateEvent) {
  @Type(() => Date)
  at?: Date;

  @Exclude({ toPlainOnly: true })
  secret?: string;
}
```
