# Values

What becomes of each value: conversions to dates, numbers and URLs, defaults, `undefined` and `null`, and the values of
other libraries, such as an `ObjectId` or a document of a database. To change a value with a function of your own, see
[transforms](transforms.md).

## Conversions

`@Type` with a built-in class converts a value. To turn a date string into a `Date`:

```typescript
import { Type } from '@kken94/class-transformer';

export class User {
  id!: number;

  email!: string;

  @Type(() => Date)
  registrationDate!: Date;
}
```

The conversions are strict: a value is converted only when it holds one of that class without doubt. Any other value
stays as it is, for the validation to reject.

| `@Type(() => ...)` | Converts                                       | Leaves as it is                         |
| ------------------ | ---------------------------------------------- | --------------------------------------- |
| `Date`             | `'2026-12-16T10:00:00Z'`, `1766000000000`      | `'2026-12-25'`, `'2026-12-16T10:00:00'` |
| `Number`           | `'42'`, `'-1.5'`, `'1e3'`                      | `''`, `' 42'`, `'0x1f'`, `'abc'`        |
| `BigInt`           | `'9007199254740993123'`, `42`                  | `''`, `'1.0'`, `'1e3'`, `true`          |
| `Boolean`          | `1`, `0`, `'true'`, `'false'`, `'1'`, `'0'`    | `'yes'`, `'TRUE'`, `''`                 |
| `String`           | `42`, `42n`, `true`                            | `NaN`, `{}`                             |
| `URL`              | `'https://example.com/a'`                      | `'/a/b'`                                |
| `Buffer`           | strings, bytes and the JSON form of a `Buffer` | numbers, other objects                  |

`@Type` converts in every transformation: `instanceToPlain` too makes a `Date` of a string in a property with
`@Type(() => Date)`.

### The exact rules

- `Date` converts a date-time of [RFC 3339](https://www.rfc-editor.org/rfc/rfc3339#section-5.6) with an offset, such as
  `2026-12-16T10:00:00Z` or `2026-12-16T11:00:00.5+01:00`, whose fields make a real date and time; a finite number of
  milliseconds since 1970 within the range of `Date`; and a date, which it copies. A date without a time, a date-time
  without an offset, whose time would depend on the time zone of the machine, February 30 and the leap second `23:59:60`
  stay as they are.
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
  `'mailto:ada@example.com'`, and a URL, which it copies. A relative address and any other string stay as they are.
- `Buffer` converts a string, read as UTF-8; a `Buffer`, a typed array, a `DataView` or an `ArrayBuffer`, whose bytes it
  copies; an array of integers from 0 to 255; and the JSON form of a `Buffer`, `{ "type": "Buffer", "data": [...] }`. It
  converts each element of any other array. No value makes it allocate more memory than the bytes it holds. For a string
  in base64, give `@Transform` a function that calls `Buffer.from(value, 'base64')`.

Any other object given to these classes is transformed as it would be without `@Type`, even one whose `toString` makes a
string of it, for the validation to reject. [Implicit conversion](#implicit-type-conversion) follows the same rules.

Only these classes and the subclasses of `Date` and `URL` convert values. Any other class makes instances of objects
only, and leaves any other value as it is. A date or a URL given to such a class is transformed as it would be without
`@Type`.

### Subclasses of `Date` and `URL`

A subclass of `Date` or `URL` converts the same values into instances of itself, in `plainToInstance` and
`instanceToInstance`. Its constructor is called with the time value, in milliseconds since 1970, or with the string or
the `href` of the URL, never through [`createInstance`](options.md#classes-whose-constructors-need-arguments). A value
of which the constructor of a subclass of `Date` makes an invalid date, as one that takes a year does, is not converted.

`instanceToPlain` makes a `Date` or a `URL` of the instances of a subclass, and converts no other value: such instances
are no plain values. An instance of one subclass that another one converts also gives it its own properties, as in the
[copies of dates and URLs](options.md#copies-of-dates-and-urls).

### Long ids: `BigInt`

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

### Dates without a time

To accept the dates without a time too, such as `2026-12-25`, convert them yourself, for example to the start of the day
in UTC:

```typescript
import { plainToInstance, Transform, Type } from '@kken94/class-transformer';

const startOfDay = (value: unknown) =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? plainToInstance(Date, `${value}T00:00:00Z`) : value;

export class Holiday {
  @Type(() => Date)
  @Transform(({ value }) => startOfDay(value), { toClassOnly: true })
  day!: Date;
}
```

`@Type` converts the dates that have a time and an offset, and leaves the others to your function. What is no date stays
as it is, for the validation to reject.

### Built-in values without `@Type`

Built-in values need no `@Type`:

- A `Buffer`, a typed array such as `Uint8Array`, a `DataView` or an `ArrayBuffer` is copied and keeps its class, but
  for the arrays of bigints in `instanceToPlain`, which become arrays of texts. A `SharedArrayBuffer` is kept as it is.
- A date and a URL are copied, by the constructor of their class. In `plainToInstance` and `instanceToInstance` an
  instance of a subclass keeps its class and its own properties; `instanceToPlain` makes a `Date` or a `URL` of it.
- A `RegExp` is copied from its source and flags.
- An object that wraps a primitive, such as `new Number(5)`, is copied with the primitive it holds, but for a `bigint`,
  whose text `instanceToPlain` writes.
- Streams, of Node.js or of the web, are kept as they are, since they can be neither copied nor walked. So are the
  values of Temporal, such as `Temporal.Instant` and `Temporal.PlainDate`, which never change.

## Defaults

A property that the plain object lacks, or holds as `undefined`, keeps its default: the value that the new instance has
from an initializer, from its constructor or from the
[`createInstance` option](options.md#classes-whose-constructors-need-arguments).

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

## Class fields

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

## Leaving out undefined and null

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
[condition](names-and-visibility.md#excluding-a-property-of-some-objects):
`@Exclude({ if: ({ value }) => value === null })`. A `null` left out counts as no value: the `forbidNonWhitelisted`
option of `@kken94/class-validator` does not refuse it.

## Implicit type conversion

> **Note:** if you use class-validator together with class-transformer, you probably do not want this option.

The `enableImplicitConversion` option converts values to the types TypeScript declares for the decorated properties,
such as `number`, `bigint` or `Date`, as `@Type` converts them (see [Conversions](#conversions)). It needs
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

## Values of other libraries

A value whose class has no decorators belongs to someone else: the `ObjectId` of a database driver, a `Decimal`, a
`File`. This library does not know what its properties mean. So `instanceToPlain` asks the value for its JSON, and the
other two functions keep the value itself:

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

The rules, where the property has no `@Type`:

- `instanceToPlain` writes what the `toJSON()` of the value returns, transformed as a value without a type. Without a
  `toJSON()` it writes the own properties that `JSON.stringify` would write.
- `plainToInstance` and `instanceToInstance` keep the value itself, with all that it holds. An object without a
  `toJSON()` that holds a promise or an instance of a class with decorators, at any depth, is made anew instead.
- A class has decorators when it or an ancestor has one of this library or a rule of class-validator, or when it is a
  `target` of [`targetMaps`](options.md#classes-you-cannot-decorate). The `toJSON()` of its instances is never called:
  its decorators choose what goes out.
- Your own classes without decorators follow these rules too. Give such a class any decorator, or name it with `@Type`,
  to get a new instance of it.
- The value given to a transformation is transformed: `plainToInstance` makes an instance of the class given, and
  `instanceToInstance` copies the instance given. The values of the same class in it go the same way, so that a tree is
  copied whole.
- Arrays, Sets, Maps, [built-in values](#built-in-values-without-type) and plain objects have rules of their own. A
  plain object is data, whose `toJSON` is a key like any other.

A `File`, a `Blob`, a `Headers` and an error have no properties that `JSON.stringify` writes, so they give `{}`: the
message of an error may hold what a client must not read. To send it, see
[this recipe](recipes.md#how-do-i-send-an-error).

### Where `@Type` names the class of the value

`plainToInstance` keeps the value itself. `instanceToInstance` makes a new instance with `new` and no arguments, then
sets its own properties. It keeps the value itself where a copy would break it:

- the value has no own properties, as a `Headers`;
- `new` throws without arguments, as for a `Decimal`. Give
  [`createInstance`](options.md#classes-whose-constructors-need-arguments) to make the instance yourself: its errors are
  thrown.

A copy loses what a class with own properties keeps in private fields: list such a class in `keepInstancesOf`.

`@Type(() => ObjectId)` is for values that are instances already, never for what a client sends: of an object such as
`{}` it makes `new ObjectId()`, a random id that the validation accepts.

### Where `@Type` names a class of yours

This is how the document of a database becomes the object of an answer. The value is transformed into the class named:

```typescript
import { Exclude, Expose, plainToInstance } from '@kken94/class-transformer';

class UserDto {
  @Expose()
  name!: string;

  @Exclude()
  password!: string;
}

declare const document: { name: string; password: string; toJSON(): object };

const dto = plainToInstance(UserDto, document); // no password, nor the field where the document keeps its data
```

- The properties with `@Expose` are read from the value itself.
- The other own properties go too, unless the class excludes them. Of a value with a `toJSON()`, they go only when the
  result of `toJSON()` has them, and as it gives them: a password that it masks goes masked. So the `_doc` of a document
  of Mongoose, which holds the password, stays out.
- This holds in the three functions, for the value given and for the values in it. `toJSON()` is called once, and only
  for a property that no decorator exposes.
- Without a `toJSON()` every other property goes. Put `@Exclude()` on the class and `@Expose()` on what may go out: then
  nothing else does. This is the safest form for every class that names a value of another library.

### Lists of other libraries

An object that gives its items to `for...of`, such as the collection of an object-relational mapper, is a list. Name the
class of its items with `@Type`:

- `instanceToPlain` writes an array of the items, each transformed as an instance of that class. `plainToInstance` makes
  an array of instances of it. A discriminator names the class of the items too.
- `instanceToInstance` keeps the list itself, with all that it holds, excluded properties included. Send what
  `instanceToPlain` makes, never a copy.
- Without `@Type`, `instanceToPlain` gives what the `toJSON()` of the list makes of its items. These may be plain
  objects that have lost their decorators, with the properties that the decorators exclude.

### `toJSON()` that calls `instanceToPlain`

A `toJSON()` may call `instanceToPlain(this)`, which then transforms the properties. An `async` one must do it before
its first `await`, or the two call each other without end.

### A library that wants its own values

To hand the plain object to a library that wants its own values in it, such as a database driver, keep them with the
`keepInstancesOf` option. Every transformation then leaves the instances of these classes and of their subclasses as
they are, at every place, whatever `@Type` and the decorators say; the `@Transform` functions still run.

```typescript
import { instanceToPlain } from '@kken94/class-transformer';
import { ObjectId } from 'mongodb';

await orders.insertOne(instanceToPlain(order, { keepInstancesOf: [ObjectId] }));
```

`plainToInstance` leaves a string or a number at such a place as it is. To make an `ObjectId` of a string, read it with
a `@Transform` function that makes the value only from text that is right, and leaves the rest for the validation to
reject:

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
