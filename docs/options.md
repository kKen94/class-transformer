# Functions and options

The functions that transform values, what each one accepts and returns, and every option they take. The decorators have
their own guides: [nested objects](nested-objects.md), [names and visibility](names-and-visibility.md),
[values](values.md) and [transforms](transforms.md).

| Function                                    | From          | To                                  |
| ------------------------------------------- | ------------- | ----------------------------------- |
| [`plainToInstance`](#plaintoinstance)       | plain objects | instances of a class                |
| [`instanceToPlain`](#instancetoplain)       | instances     | plain objects, for `JSON.stringify` |
| [`instanceToInstance`](#instancetoinstance) | instances     | new instances, copies               |

Each has an [async form](transforms.md#async-transformations), which waits for promises.

## plainToInstance

Transforms a plain object into an instance of a class, or an array of plain objects into an array of instances.

```typescript
import { plainToInstance } from '@kken94/class-transformer';

const user = plainToInstance(User, userJson);
const users = plainToInstance(User, usersJson);
```

The class may be abstract when it has [`@Discriminator`](nested-objects.md#a-discriminator-on-the-class): the plain
object then names the subclass to make.

The value is an object, or an array of objects:

- `null` and `undefined` come back as they are.
- Any other value that is no object, such as a string, throws a
  [`TransformationError`](recipes.md#how-do-i-answer-400-to-a-wrong-body), and so does an array that holds one. The
  types refuse them too, and a value of type `unknown`, such as what `JSON.parse` returns: narrow it to an object first.
- A built-in object, such as a `Date`, a `URL` or a `Uint8Array`, comes back copied, as it would in a property, although
  the result type names the class.
- A `Map` given with `Map`, or a `Set` given with `Set`, or with a subclass of them, comes back as a new instance of
  that class. It holds the entries or the elements of the value, transformed as those of a property are.
- With any other class, a `Set` gives an array of instances, and a `Map` throws a `TransformationError`, also in an
  array: give `Object.fromEntries(map)` when its entries are the properties of one instance, and `[...map.values()]`
  when each of its values is one.

The types do not compare the object with the class, whose names, dates and optional properties may differ in it. To
check an object that you write yourself, add `satisfies` with the type that it should have.

```typescript
import { plainToInstance } from '@kken94/class-transformer';

const body: unknown = JSON.parse('{ "firstName": "Umed" }');
const fromBody = typeof body === 'object' ? plainToInstance(User, body) : undefined;
```

The built-in classes `String`, `Number`, `Boolean`, `BigInt`, `Date`, `URL` and `Buffer`, and the subclasses of `Date`
and `URL`, take values of any type, and convert them as [`@Type` does](values.md#conversions). A value that they cannot
convert comes back as it is, so the result has the type `unknown`:

```typescript
import { plainToInstance } from '@kken94/class-transformer';

const homepage = plainToInstance(URL, 'https://example.com/'); // a URL
const holiday = plainToInstance(Date, '2026-12-25'); // '2026-12-25': a date without a time stays a string
```

A property that the plain object lacks, or holds as `undefined`, keeps [its default](values.md#defaults), such as the
value of an initializer.

## instanceToPlain

Transforms an instance into a plain object, ready for `JSON.stringify`. Its type is `Record<string, unknown>`, or an
array of them for an array: the decorators choose its properties when the code runs, so check a value before using it.

```typescript
import { instanceToPlain } from '@kken94/class-transformer';

const plainPhoto = instanceToPlain(photo);
const json = JSON.stringify(instanceToPlain(photo));
```

A date and a value of another library give what they would in a property, although the result type is a record: a
`Date`, and for an `ObjectId` the string that its `toJSON()` returns (see
[Values of other libraries](values.md#values-of-other-libraries)).

A `bigint` gives its decimal text, wherever it is, and a `BigInt64Array` or a `BigUint64Array` an array of such texts:
JSON has none, and `JSON.stringify` throws an error for one.

## instanceToInstance

Transforms an instance into a new instance of its class: a copy that applies the decorators.

```typescript
import { instanceToInstance } from '@kken94/class-transformer';

const copy = instanceToInstance(photo);
```

The copy is deep but for the [values of other libraries](values.md#values-of-other-libraries), which it shares with the
instance: those of classes without decorators, such as an `ObjectId`.

A property that the decorators leave out is not copied: the copy has what the constructor gives it.

### Copies of collections

An array, a `Set` and a `Map` are copied into a new one, and an instance of a subclass of them into a new instance of
that subclass. The [`createInstance` option](#classes-whose-constructors-need-arguments) makes it, or else its
constructor called without arguments; the elements or entries that the constructor adds are removed.

The copy gets the elements or entries of the collection first, and then its other own properties, such as its fields,
transformed with the decorators of the subclass. A property that they leave out keeps what the constructor or
`createInstance` gave it.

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

### Copies of dates and URLs

An instance of a subclass of `Date` or `URL` keeps its class too. The constructor of the class makes the copy, called
with the time value of the date or the `href` of the URL, never `createInstance`. It must keep that value: one that
takes something else, such as a year, makes the transformation throw a `TypeError` rather than make a wrong copy.

The copy then gets the own properties of the instance, such as the time zone of a date. They are part of what the
instance is, so they keep their names, and only the decorators of the class leave some out, with the `groups`, `version`
and `ignoreDecorators` options. The other options that choose or rename properties do not apply to them.

`@Type(() => Date)` or `@Type(() => URL)` on the property gives a `Date` or a `URL` without these properties.

### Functions, and copies of everything

A function that a property holds, such as a comparator, is copied as it is, and never called. Where the constructor
gives the property a function, such as an arrow function bound to the instance, the copy keeps its own.

The `ignoreDecorators` option copies every property, whatever `@Expose`, `@Exclude` and `@Transform` say, on the
properties and on the classes. `@Type` and `@Discriminator` still give the class of each value. In `instanceToPlain` it
does the same: a value that a `@Transform` function masks then goes out whole.

## ClassTransformer

The `ClassTransformer` class has the three functions above and their async forms as methods, for code that receives it
as a service:

```typescript
import { ClassTransformer } from '@kken94/class-transformer';

const transformer = new ClassTransformer();
const user = transformer.plainToInstance(User, userJson);
```

## Options

The transformation functions take these options:

| Option                     | Default     | What it does                                                                                                 |
| -------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------ |
| `strategy`                 | none        | `'excludeAll'` transforms only the [properties with `@Expose`](names-and-visibility.md#excluding-by-default) |
| `excludeExtraneousValues`  | `false`     | Keeps only the [declared properties](names-and-visibility.md#keeping-only-the-declared-properties)           |
| `groups`                   | none        | The [groups](names-and-visibility.md#groups) of the transformation                                           |
| `version`                  | none        | The [version](names-and-visibility.md#versions) of the transformation                                        |
| `excludePrefixes`          | none        | Leaves out the properties whose name starts with one of these [prefixes](names-and-visibility.md#prefixes)   |
| `namingPolicy`             | none        | [Names the properties](names-and-visibility.md#naming-policies) in plain objects, such as in snake_case      |
| `ignoreDecorators`         | `false`     | Ignores `@Expose`, `@Exclude` and `@Transform`; `@Type` and `@Discriminator` still apply                     |
| `exposeUnsetFields`        | `true`      | `false` leaves out [the properties that hold `undefined`](values.md#leaving-out-undefined-and-null)          |
| `exposeNullFields`         | `true`      | `false` leaves out [the properties that hold `null`](values.md#leaving-out-undefined-and-null)               |
| `enableImplicitConversion` | `false`     | Converts values to the [declared types](values.md#implicit-type-conversion)                                  |
| `keepInstancesOf`          | none        | The classes whose instances stay [as they are](values.md#a-library-that-wants-its-own-values)                |
| `targetMaps`               | none        | Gives the class of nested properties [without `@Type`](#classes-you-cannot-decorate)                         |
| `context`                  | none        | What your functions need [from outside the value](transforms.md#giving-the-functions-a-context)              |
| `direction`                | `'input'`   | `'output'` makes `plainToInstance` read [what `instanceToPlain` wrote](#reading-what-instancetoplain-wrote)  |
| `createInstance`           | `new cls()` | [Makes the instances](#classes-whose-constructors-need-arguments) of the classes                             |
| `enableCircularCheck`      | `false`     | Leaves out the [references to an object being transformed](#circular-references)                             |
| `maxDepth`                 | `64`        | The [deepest nesting](#nesting-depth) that the value may have                                                |
| `signal`                   | none        | Aborts an [async transformation](transforms.md#async-transformations); the async functions only              |

`strategy` and `excludeExtraneousValues` choose the properties of classes: an object without a class is data, and keeps
all its keys.

## Classes you cannot decorate

`targetMaps` gives the class of nested properties without `@Type`, for a class that comes from elsewhere:

```typescript
import { plainToInstance } from '@kken94/class-transformer';

class Customer {
  name!: string;
}

class Invoice {
  customer!: Customer;
}

const targetMaps = [{ target: Invoice, properties: { customer: Customer } }];
const invoice = plainToInstance(Invoice, { customer: { name: 'Ada' } }, { targetMaps });
// invoice.customer is a Customer
```

When two maps name a property of a class, the last one wins. To give such a class the other decorators, call them as
functions: `Exclude()(Invoice.prototype, 'internalNote')`.

## Reading what instanceToPlain wrote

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

With `direction: 'output'`:

- the names, the paths, the exclusions, the strategies, the groups, the versions and the naming policy are those of
  `instanceToPlain`;
- the functions of `@Type` and `@Transform` stay those of `plainToInstance`;
- properties that write one name all read it;
- the conditions of `@Exclude` are not asked, since what is in the plain object went out.

The other transformations ignore the option.

The names are those of the class that `@Type` gives. An instance of a subclass that gives a property another name is
written with that name, and only a [discriminator](nested-objects.md#a-discriminator-on-the-class) tells
`plainToInstance` which subclass it was.

## Classes whose constructors need arguments

`plainToInstance` and `instanceToInstance` make each instance with `new` and no arguments, then set its properties. For
a class whose constructor needs arguments, give the `createInstance` option a function that makes the instances. It
receives the class and the object being transformed, which is the plain object or the instance being copied, and returns
the new instance. The transformation then sets its properties as usual.

A private or a protected constructor is called like any other, and the types accept its class wherever a class is named.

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

The properties that the plain object lacks keep the values that the function gave them.

The function is called for:

- each instance of a class that the transformation makes, nested ones and those of discriminators included;
- each instance of a subclass of `Array`, `Set` or `Map` that it fills. The source is then the collection being copied,
  or the value whose elements or entries `plainToInstance` transforms. Return a new, empty collection of that kind:
  neither an object made with `Object.create` nor the source is one.

It is never called for arrays, Sets and Maps themselves, records, plain objects, the
[values of other libraries](values.md#values-of-other-libraries) that stay as they are, and built-in values. Dates and
URLs are among these: the constructor of a subclass of `Date` or `URL` makes its instances, with a time value or a URL
string.

It must return an object, though not necessarily an instance of the class. Anything else makes the transformation throw
a `TypeError`.

`instanceToPlain` calls it only to learn the
[declared properties](names-and-visibility.md#keeping-only-the-declared-properties) of a class, with an empty object as
the source.

## Circular references

By default the library does not look for circular references: an object that refers to itself, directly or through other
objects, arrays, Sets or settled promises, makes the transformation fail with a `MaxDepthExceededError` (see
[Nesting depth](#nesting-depth)). The functions without `Async` leave promises as promises: one that leads back to its
object gives it again, level after level, and the one past the limit rejects with that error.

With the `enableCircularCheck` option, a property or an element that refers to an object, an array or a `Set` being
transformed is left out. `instanceToInstance` keeps it instead, pointing to the original. The check has a cost, so turn
it on only for data that can have cycles, such as
[entities that refer to each other](recipes.md#how-do-i-write-entities-that-refer-to-each-other).

## Nesting depth

A request body of a few kilobytes can nest objects thousands of levels deep, enough to overflow the stack. So every
transformation stops at 64 levels, the default of the `maxDepth` option. A deeper value throws a
`MaxDepthExceededError`. Its `maxDepth` property has the limit, its `path` leads to the first object past it, and its
message never shows the value: a server [answers 400](recipes.md#how-do-i-answer-400-to-a-wrong-body) with it.

```typescript
import { plainToInstance } from '@kken94/class-transformer';

const user = plainToInstance(User, userJson, { maxDepth: 16 });
```

The option takes a positive integer or `Infinity`; any other value throws a `RangeError`. `Infinity` removes the check,
not the limit of the call stack, which a few hundred levels reach: the error is then a `RangeError` of the engine,
`Maximum call stack size exceeded`. Promises take no stack: without the check, one that leads back to its object is
followed without end.

Each object, array, `Set` and `Map` that the transformation walks is a level, the value itself included. So are an
instance of a subclass of `Date` or `URL` whose own properties are copied, and a value whose `toJSON()` is called.
