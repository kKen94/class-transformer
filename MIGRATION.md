# Migrating to class-transformer 2.0

Two guides, each straight to 2.0:

- [From 1.x](#from-1x), for the earlier versions of `@kken94/class-transformer`;
- [From 0.5](#from-05), for the original `class-transformer`.

Both go through [Before the upgrade](#before-the-upgrade): five changes that give no error, and that can send or accept
more than before. The [changelog](CHANGELOG.md) lists every change, and the [README](README.md) describes the library as
it is now.

## From 1.x

1. Search your code for the five changes of [Before the upgrade](#before-the-upgrade).
2. Install the packages that you use at 2.0 with one command, since each asks for the others at that version:

   ```bash
   npm install @kken94/class-transformer@2 @kken94/class-validator@2 @kken94/routing-controllers@2
   ```

3. Run `npm ls @kken94/class-transformer`: no dependency may bring 1.x. The two versions do not know each other's
   classes, and 2.0 throws a `TypeError` that names a class decorated with 1.x.
4. Compile, and run your tests.
5. Go through [the other changes](#the-other-changes).

From 1.0, follow [Migrating from 1.0](CHANGELOG.md#migrating-from-10) too, in the changelog of 1.1.0.

### Before the upgrade

**Decorators with options on a class.** Search for them:

```bash
grep -rnE '^@(Exclude|Expose)\(\{' src
```

On a class, `toClassOnly` and `toPlainOnly` had no effect: the decorator chose the properties in both directions. Now it
does so only in the direction that the option names. In the other one:

- with `@Exclude({ toClassOnly: true })`, `instanceToPlain` writes every property, those without `@Expose()` included;
- with `@Exclude({ toPlainOnly: true })`, `plainToInstance` accepts every property.

Remove the option to keep what the class did. The `groups`, `since` and `until` of an `@Expose` on a class count now
too.

**The strategy `'excludeAll'` in the options.** Search for it:

```bash
grep -rn 'excludeAll' src
```

An object without a class is data, which now keeps its keys. Before, this strategy made `{}` of it, and so did
`excludeExtraneousValues` with `@Type(() => Object)`. In the classes that you transform with one of these options, look
at the properties with `@Expose()` that have no `@Type`, or have `@Type(() => Object)`:

- `plainToInstance` takes whatever object a client sends for them, such as `{ "$gt": "" }` in the place of a string.
  Give them a rule of class-validator, the `@Type` of a class or a `@Transform`.
- `instanceToPlain` writes all that they hold. The model of a database library goes out as its `toJSON()` writes it, a
  password hash included. Name with `@Type` a class that has `@Exclude()` and exposes what may go out. Without the
  `@Exclude()`, every property of a model without a `toJSON()` goes out, and of one with a `toJSON()` those that it
  returns, with the values that it gives them.

**Defaults of exposed properties.** Search for the properties that have both `@Expose` and an initializer, and look at
the constructors of the classes with `@Expose`, and at your `createInstance` function, for the values that they give:

```bash
grep -rnA3 '@Expose(' src | grep ' = '
```

`plainToInstance` keeps such a value when the plain object lacks the property, or holds it as `undefined`. Before, the
property became `undefined`, unless `exposeDefaultValues` was true: that option is gone, so remove it.

- A rule such as `@IsDefined()` now accepts an object without the property.
- The body of a partial update now holds the defaults of what the client left out, and would write them over the values
  that are stored: remove the defaults from such a class.
- The `@Transform` functions receive the default as `value`. One that looks for `undefined` there, to read another key,
  reads `obj` instead: `({ value, obj }) => obj.email ?? obj.mail ?? value`.

**Values of classes without decorators.** Search for the classes of yours and for the copies that this concerns:

```bash
grep -rnE 'toJSON\(|[iI]nstanceToInstance' src
```

- `instanceToPlain` writes what the `toJSON()` of such a value returns. Before, it wrote the properties of the value.
  This is right for an `ObjectId` or a `Decimal`, but the collection of an object-relational mapper may write its items
  without their decorators, with what `@Exclude()` hides: name the class of the items with `@Type`.
- A class of yours follows the same rule when it has a `toJSON()` and no decorators. To have it written property by
  property, give it one, such as `@Expose()` on the class.
- `instanceToInstance` keeps such a collection, and any value with a `toJSON()`, as it is, with what `@Exclude()` hides
  in it. Send what `instanceToPlain` makes, never a copy.
- `instanceToInstance` still makes a new instance of a class of yours where `@Type` names it, or when you give it the
  instance. It now keeps the value itself when the value has no own properties, or when the constructor throws without
  arguments, an error that the function threw before. To copy such a value, give `createInstance`.
- `plainToInstance` given an instance of another class, without decorators and with a `toJSON()`, such as the document
  of a database, takes the own properties that your class does not expose from what `toJSON()` returns, and leaves out
  those that it lacks. Before, it took them all from the instance. To read one from the instance, expose it.

**The option `ignoreDecorators`.** Search for it:

```bash
grep -rn 'ignoreDecorators' src
```

It ignores `@Transform` too. In the classes that you transform with this option, look at the functions that hide or
clean a value, such as one that masks the number of a card: `instanceToPlain` now writes the whole number, and
`plainToInstance` takes the value as it came.

### The other changes

| What you have                                                    | What 2.0 does                                                                                      | What to do                                                                    |
| ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| a property that holds a function, sent on purpose                | leaves it out; before, it sent what the function returns                                           | give the property `@Expose()`                                                 |
| objects with an unknown discriminator name, or none              | throws a `DiscriminatorError`; before, it made an instance of the class of `@Type`                 | answer 400 Bad Request, or add a `fallback`                                   |
| a type function next to a `discriminator`                        | never calls it                                                                                     | to choose the class yourself, drop the discriminator and read `value`         |
| `subTypes` that are empty, or lack a class or a name             | throws a `TypeError`                                                                               | complete the list                                                             |
| an instance of a subclass under `@Type(() => Base)`              | follows the names and the types of the subclass, and keeps its class in a copy                     | check the names in the output, which never shows more than before             |
| a `@Transform` on a property with `@Expose({ path })`            | also runs when the path is missing, with the default or `undefined` as `value`; before, it did not | check the value before you use it, or the function throws an error            |
| a property declared as `bigint`, with `enableImplicitConversion` | holds a `bigint`; before, it held the text or the number of the plain object                       | check the code that reads it: `JSON.stringify` throws an error for a `bigint` |
| several `@Expose` on one property                                | uses the top one of those that apply; before, only the top one counted                             | check the names that the others give                                          |
| `@Expose({ name })` on a class                                   | throws a `TypeError`                                                                               | remove the name, which had no effect                                          |
| an instance of a class without decorators, in a property         | keeps it in a copy and in `plainToInstance`; before, it made a new one                             | give the class a decorator to have a new one                                  |
| `exposeUnsetFields: false`                                       | leaves the fields that hold `undefined` out of the instances too                                   | check the code that reads their keys                                          |
| a `bigint` that `instanceToPlain` writes                         | gives its text; before, `JSON.stringify` threw an error, or ran your `toJSON`                      | check the code and the clients that read a `bigint` or a number there         |
| `defaultMetadataStorage`                                         | has other methods                                                                                  | see the next table                                                            |
| code that writes the shared metadata                             | reads another key and another form                                                                 | follow [the README](README.md#data-shared-with-other-libraries)               |
| tests that call a `@Transform` or `@Type` function               | gives a `context` to both, and a `value` to that of `@Type`                                        | add them to the parameter                                                     |

`defaultMetadataStorage` tells what the decorators mean in a transformation, no longer how they were written:

| Before                                                                                   | Now                                                                       |
| ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| `findExposeMetadata`, `findExposeMetadataByCustomName` and `getExposedProperties`        | `findPlainPlace`                                                          |
| `findExcludeMetadata`, `getExcludedMetadatas`, `getExcludedProperties` and `getStrategy` | `findPlainPlace`, which gives `undefined` for a property that is left out |
| `findTypeMetadata`                                                                       | `findDeclaredType` and `findDiscriminator`                                |
| `getExposedMetadatas`                                                                    | the same, with every `@Expose` of a property                              |
| `findTransformMetadatas`                                                                 | gone, without a replacement                                               |
| `addExposeMetadata`, `addExcludeMetadata`, `addTypeMetadata` and `addTransformMetadata`  | the decorator called as a function: `Expose()(User.prototype, 'id')`      |

## From 0.5

1. You need Node.js 22.12 or later, or a browser through a bundler, and TypeScript 5.2 or later. Install the package in
   place of the original one:

   ```bash
   npm uninstall class-transformer
   npm install @kken94/class-transformer
   ```

2. Change your imports from `class-transformer` to `@kken94/class-transformer`. Everything comes from the package root:
   deep imports, such as `class-transformer/cjs/storage`, are gone. The libraries built on the original package, such as
   routing-controllers 0.11, go on using it: see [Installation](README.md#installation) for those that take their place.
3. Replace the functions that 0.5 had deprecated:

   | 0.5                                      | 2.0                                                                     |
   | ---------------------------------------- | ----------------------------------------------------------------------- |
   | `plainToClass(cls, plain)`               | `plainToInstance(cls, plain)`                                           |
   | `classToPlain(object)`                   | `instanceToPlain(object)`                                               |
   | `serialize(object)`                      | `JSON.stringify(instanceToPlain(object))`                               |
   | `deserialize(cls, json)`                 | `plainToInstance(cls, JSON.parse(json) as object)`                      |
   | `deserializeArray(cls, json)`            | `plainToInstance(cls, JSON.parse(json) as unknown[])`                   |
   | `plainToClassFromExist(instance, plain)` | field initializers for the defaults, with `plainToInstance(cls, plain)` |
   | `classToPlainFromExist(object, plain)`   | `Object.assign(plain, instanceToPlain(object))`                         |
   | `classToClassFromExist(object, target)`  | `Object.assign(target, instanceToInstance(object))`                     |

   To fill an instance that exists, as `plainToClassFromExist` did, return it from the `createInstance` option:

   ```typescript
   import { plainToInstance } from '@kken94/class-transformer';

   plainToInstance(User, userJson, {
     createInstance: (cls, source) => (source === userJson ? user : new cls()),
   });
   ```

   The properties that the plain object lacks keep the values of the instance.

4. Compile. The compiler finds these:
   - The `value` of a `@Transform` function is `unknown`, no longer `any`. Check it, or state its type where your own
     code made it: `@Transform(({ value }: TransformFnParams<string>) => value.trim(), { toPlainOnly: true })`. The
     values of what `instanceToPlain` returns are `unknown` too.
   - `plainToInstance` takes objects, arrays, `null` and `undefined`: narrow a value of type `unknown` first. With a
     built-in class, such as `Date`, it returns `unknown`, since a value that it cannot convert comes back as it is.
   - The type function of `@Type` returns a class. `ClassConstructor<T>` is `new (...args: never[]) => T`.
   - `TransformationType` is an object, no longer an enum: replace `TransformationType[type]` with comparisons.
   - `defaultMetadataStorage` has other methods: see [the other changes](#the-other-changes).
5. Start the program: a decorator that cannot work throws a `TypeError` when its class is defined. `@Type()` without a
   type function needs reflect-metadata and `emitDecoratorMetadata`: give it one, such as `@Type(() => Photo)`. Remove
   the decorators from `static` members and from those named with a symbol, where they had no effect.
6. Go through [Before the upgrade](#before-the-upgrade), then through [the other changes](#the-other-changes): what they
   say of the versions before 2.0 holds for 0.5 too. Then come [the changes from 0.5 only](#the-changes-from-05-only).
7. Look at the values that come from clients:
   - Answer 400 Bad Request to a `MaxDepthExceededError`. The value is nested deeper than 64 levels, which 0.5 followed
     until the stack overflowed. For data that is deeper, raise the `maxDepth` option.
   - Answer the same to a `DiscriminatorError`, for an object whose discriminator property has an unknown name, or none.
   - Check that a value is an object or an array before you give it to `plainToInstance`, which throws a `TypeError` for
     a string or another primitive. 0.5 gave it back as it was.
8. To move to standard decorators, remove `experimentalDecorators` and `emitDecoratorMetadata` from `tsconfig.json`.
   Standard decorators come without the declared types: give every `@Type` a type function, and the `collection` option
   to Maps, Sets and subclasses of `Array`. `enableImplicitConversion` has no effect with them.

### The changes from 0.5 only

None of these gives an error when you compile. In the values that come in:

- **Conversions are strict.** `@Type` with `Date`, `Number`, `Boolean`, `String` or `Buffer`, and
  `enableImplicitConversion`, convert a value only when it holds one without doubt, and leave any other as it is, for
  the validation to reject. In 0.5 `'false'` became `true`, `''` became `0`, and an object `'[object Object]'`.
- **Dates need an offset.** A string becomes a `Date` when it is a date-time of RFC 3339, such as
  `2026-12-16T10:00:00Z`. To take one without a time, such as `2026-12-25`, convert it with a `@Transform`:
  [Converting date strings into Date objects](README.md#converting-date-strings-into-date-objects) has the function.
- **`@Type(() => URL)` makes a `URL`** of a string that holds one. In 0.5 the string stayed.
- **`@Expose({ name })` keeps to its options.** `plainToInstance` reads the property only in the `groups` and the
  versions of the decorator, and under its name only. With `toClassOnly` or `toPlainOnly`, the name holds in that
  direction only.
- **A version of 0 counts.** `@Expose({ until: 0 })` leaves the property out from version 0 on. In 0.5 it set no limit.

In the strategies and the defaults:

- **`@Exclude()` and `@Expose()` on a class hold for its subclasses.** In 0.5 a subclass of a class with `@Exclude()`
  transformed every property that it did not exclude: give `@Expose()` to one that must go on doing so. A subclass of a
  class with `@Expose()` no longer follows the `strategy: 'excludeAll'` of the options.
- **`ignoreDecorators` ignores the decorators on classes too.** In 0.5 a class with `@Exclude()` still gave nothing.
- **`excludeExtraneousValues` with `@Expose()` on the class** keeps the properties that the class declares. In 0.5 it
  kept none: check that the class declares only what you want.
- **`@Transform` functions run on the defaults.** In 0.5 they did not, even with `exposeDefaultValues`.

In what the functions return and copy:

- **A `@Transform` function that returns a promise** makes the sync functions throw a `TypeError`. Move it to
  `plainToInstanceAsync`, `instanceToPlainAsync` or `instanceToInstanceAsync`, which wait for it.
- **`instanceToInstance` keeps the names of the class.** In 0.5 the copy also held a property renamed by
  `@Expose({ name })` under that name.
- **It keeps the class of collections.** A `Set` stays a `Set`, and an instance of a subclass of `Array`, `Set` or `Map`
  stays one, with the other properties that it has. In 0.5 most became arrays and Maps. Give `@Exclude()` to a property
  that a copy must not have, such as a cache, a read-only one, or a link back to the owner.
- **A collection holds only its elements.** `plainToInstance` and `instanceToInstance` remove those that the constructor
  of such a subclass adds: add them afterwards. They call the constructor without arguments; where it needs some, the
  `createInstance` option must return a new, empty collection of that class.
- **A date and a URL keep their class.** In 0.5 the copy of an instance of a subclass of `Date` was a `Date`, and that
  of a URL threw an error. Now the constructor of the class makes the copy, from a time value or a URL string. Where it
  takes something else, `@Type(() => Date)` or `@Type(() => URL)` on the property gives a plain one instead.
