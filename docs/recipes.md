# Recipes

Answers to the questions that come up most, each with a complete example. They use what the other guides describe:
[nested objects](nested-objects.md), [names and visibility](names-and-visibility.md), [values](values.md),
[transforms](transforms.md) and [options](options.md).

## How do I make `JSON.stringify` hide what `@Exclude()` hides?

```typescript
import { Exclude, instanceToPlain } from '@kken94/class-transformer';

class User {
  name = 'Ada';

  @Exclude()
  password = 'secret';

  toJSON() {
    return instanceToPlain(this);
  }
}

const text = JSON.stringify({ user: new User() }); // {"user":{"name":"Ada"}}
```

`JSON.stringify` knows nothing of the decorators, but it calls `toJSON()`. So a user that ends in a log, or in an answer
that nobody transformed, goes without its password.

## How do I turn an entity into the object of an answer?

```typescript
import { Expose, plainToInstance, Type } from '@kken94/class-transformer';

class AuthorDto {
  @Expose()
  name!: string;
}

class PostDto {
  @Expose()
  title!: string;

  @Expose()
  @Type(() => AuthorDto)
  author!: AuthorDto;
}

const entity = { id: 1, title: 'Rome', author: { id: 7, name: 'Ada', password: 'secret' } };
const dto = plainToInstance(PostDto, entity, { excludeExtraneousValues: true });
// PostDto { title: 'Rome', author: AuthorDto { name: 'Ada' } }
```

`plainToInstance` reads an instance of another class, such as an entity of TypeORM, as it reads a plain object, and
`excludeExtraneousValues` leaves out all that the class does not list. For lazy relations, which are promises, use
[`plainToInstanceAsync`](transforms.md#async-transformations).

## How do I write entities that refer to each other?

```typescript
import { instanceToPlain, Type } from '@kken94/class-transformer';

class Author {
  name = 'Ada';

  @Type(() => Book)
  books: Book[] = [];
}

class Book {
  title = 'Notes';

  @Type(() => Author)
  author!: Author;
}

const author = new Author();
author.books.push(Object.assign(new Book(), { author }));

const plain = instanceToPlain(author, { enableCircularCheck: true });
// { name: 'Ada', books: [{ title: 'Notes' }] }
```

Without the option, circular references throw a `MaxDepthExceededError`.
[`enableCircularCheck`](options.md#circular-references) leaves out a reference to an object that is being written, here
the `author` of the book. Lazy relations that load new objects each time never come back to the same one, so the option
does not find them: leave one side out with `@Exclude()`. To choose what goes out, make the object of the answer, as in
the recipe above.

## How do I send a document of MongoDB?

```typescript
import { Exclude, Expose, plainToInstance, Transform } from '@kken94/class-transformer';

@Exclude()
class UserDto {
  @Expose({ name: '_id' })
  @Transform(({ value }) => String(value), { toClassOnly: true })
  id!: string;

  @Expose()
  name!: string;
}

// UserModel is a model of Mongoose.
const document = await UserModel.findOne({ name: 'Ada' });
const dto = plainToInstance(UserDto, document);
// UserDto { id: '65f0c0c0c0c0c0c0c0c0c0c0', name: 'Ada' }
```

`@Exclude()` on the class lets out only what has `@Expose()`, whatever the document holds. To write the document itself,
[`instanceToPlain`](values.md#values-of-other-libraries) gives what its `toJSON()` returns, with an `ObjectId` as text.

## How do I know which properties the client sent in a PATCH?

```typescript
import { plainToInstance } from '@kken94/class-transformer';

class UpdateUser {
  name?: string;
  phone?: string | null;
}

const changes = plainToInstance(UpdateUser, { phone: null }, { exposeUnsetFields: false });
const sent = Object.keys(changes); // ['phone']
```

`exposeUnsetFields: false` leaves out the fields that nobody sent, so `Object.assign(user, changes)` keeps their values,
while `null` still clears one. Give such a class no initializers: a default would count as sent.

## How do I read an API in Angular?

```typescript
import { httpResource } from '@angular/common/http';
import { signal } from '@angular/core';
import { plainToInstance, Type } from '@kken94/class-transformer';

class Invoice {
  id!: number;

  @Type(() => Date)
  dueAt!: Date;

  isLate() {
    return this.dueAt < new Date();
  }
}

export class InvoicePage {
  readonly id = signal(7);
  readonly invoice = httpResource(() => `/api/invoices/${this.id()}`, {
    parse: body => plainToInstance(Invoice, body as object),
  });
}
```

`invoice.value()` is an `Invoice`, with its date and its `isLate()`. What `plainToInstance` throws, such as the error of
a body nested too deep, is in `invoice.error()`.

- `parse` receives an `unknown`, which `plainToInstance` refuses: write `body as object`, or `body as object[]` for a
  list.
- With `HttpClient`, write `http.get<object>(url).pipe(map(body => plainToInstance(Invoice, body)))`.
- To send an instance, give `HttpClient` what `instanceToPlain` returns for it.
- If the server shares its classes with the application, add
  [`direction: 'output'`](options.md#reading-what-instancetoplain-wrote).

Tried with Angular 22.3. In its production build this package adds 15 kB to what the browser downloads, and
class-transformer 0.5.1 adds 3 kB.

## How do I make a page of any class?

```typescript
import { type ClassConstructor, plainToInstance, Type } from '@kken94/class-transformer';

class City {
  name!: string;
}

function pageOf<T>(itemType: ClassConstructor<T>) {
  class Page {
    total!: number;

    @Type(() => itemType)
    items!: T[];
  }
  return Page;
}

const CityPage = pageOf(City);
const page = plainToInstance(CityPage, { total: 1, items: [{ name: 'Rome' }] });
// page.items[0] is a City
```

TypeScript does not keep the `T` of a `Page<T>` when the code runs, so a function makes a class for each type of item.
Call it once for each, at module level: see [Generic classes](nested-objects.md#generic-classes).

## How do I convert a value entirely by myself?

```typescript
import { plainToInstance, Transform } from '@kken94/class-transformer';

class Trip {
  @Transform(({ value }) => (typeof value === 'string' ? value.split(',') : value), { toClassOnly: true })
  stops!: string[];
}

const trip = plainToInstance(Trip, { stops: 'Rome,Naples' }); // Trip { stops: ['Rome', 'Naples'] }
```

Leave `@Type` out: `value` is then what the plain object holds. With `@Type`, `plainToInstance` converts the value
before your function receives it.

## In which order do the decorators run?

```typescript
import { plainToInstance, Transform, Type } from '@kken94/class-transformer';

class Price {
  @Transform(({ value }) => Number(value) + 1, { toClassOnly: true })
  @Transform(({ value }) => Number(value) * 10, { toClassOnly: true })
  @Type(() => Number)
  amount!: number;
}

const price = plainToInstance(Price, { amount: '4' }); // '4' becomes 4, then 5, then 50
```

`plainToInstance` asks the conditions of `@Exclude`, then converts with `@Type`, then runs the `@Transform` functions
from the top one to the bottom one. `instanceToPlain` runs them before `@Type`. Where you write `@Type`, `@Expose` and
`@Exclude` among the others changes nothing.

## How do I trim every string?

```typescript
import { type MemberDecorator, plainToInstance, Transform } from '@kken94/class-transformer';

const Trim = (): MemberDecorator =>
  Transform(({ value }) => (typeof value === 'string' ? value.trim() : value), { toClassOnly: true });

class Contact {
  @Trim()
  name!: string;

  @Trim()
  email!: string;
}

const contact = plainToInstance(Contact, { name: ' Ada ', email: 'ada@example.com ' });
// Contact { name: 'Ada', email: 'ada@example.com' }
```

A decorator of your own keeps one `@Transform` in one place. It returns any other value as it is, for the validation to
reject.

## How do I read a `Map` whose keys are numbers?

```typescript
import { plainToInstance, Transform, Type } from '@kken94/class-transformer';

class Stock {
  @Type(() => Number, { collection: Map })
  @Transform(({ value }) => (value instanceof Map ? new Map([...value].map(([id, n]) => [Number(id), n])) : value), {
    toClassOnly: true,
  })
  quantities!: Map<number, number>;
}

const stock = plainToInstance(Stock, { quantities: { 7: 3 } }); // Stock { quantities: Map(1) { 7 => 3 } }
```

The keys of JSON are strings, so the `Map` has the key `'7'` until your function converts it. `instanceToPlain` writes
the keys as strings again.

## How do I validate the property that names the class?

```typescript
import { Discriminator, plainToInstance } from '@kken94/class-transformer';
import { IsString } from '@kken94/class-validator';

@Discriminator({
  property: 'kind',
  keepDiscriminatorProperty: true,
  subTypes: () => [{ value: Circle, name: 'circle' }],
})
abstract class Shape {
  @IsString()
  kind!: string;
}

class Circle extends Shape {
  radius!: number;
}

const circle = plainToInstance(Shape, { kind: 'circle', radius: 2 }); // Circle { kind: 'circle', radius: 2 }
```

Without `keepDiscriminatorProperty` the instance has no `kind`, and `@IsString()` refuses every right body. You can also
leave the rule out: `plainToInstance` already refuses an unknown name, with a `DiscriminatorError`.

## How do I answer 400 to a wrong body?

```typescript
import { plainToInstance, TransformationError } from '@kken94/class-transformer';

/** The status and the body of the answer. */
function createUser(body: object): [status: number, answer: object] {
  try {
    return [201, plainToInstance(User, body)];
  } catch (error) {
    if (error instanceof TransformationError) return [400, { detail: error.message }];
    throw error;
  }
}

createUser([{ name: 'Ada' }, 'Grace']);
// [400, { detail: '[1] must be an object, not a string, to become an instance of User' }]
```

`TransformationError` is the class of the errors that a value causes by what it holds:

- `DiscriminatorError`, for an object whose [discriminator](nested-objects.md#a-name-that-is-unknown-or-missing) names
  no class, with the `names` that are accepted there;
- `MaxDepthExceededError`, for a value [nested too deep](options.md#nesting-depth);
- `TransformationError` itself, for a text or a number where `plainToInstance` makes an instance.

The `path` of the error has the keys that lead to the wrong value, `[1]` here, and its `reason` says what is wrong
there. The message joins the two, but for a value nested too deep, whose path would be long, and says nothing of what
the value holds.

A `@Transform` function that cannot convert its value throws one too, and says what the value must be. The error gets
the keys that lead to the value:

```typescript
import { plainToInstance, Transform, TransformationError } from '@kken94/class-transformer';

class Trip {
  @Transform(({ value }) => {
    if (typeof value === 'string' && Intl.supportedValuesOf('timeZone').includes(value)) return value;
    throw new TransformationError('must be a time zone');
  })
  timeZone!: string;
}

plainToInstance(Trip, [{ timeZone: 'Rome' }]); // throws "[0].timeZone must be a time zone"
```

When something inside the value is wrong, give its keys: `new TransformationError('must be a text', { path: [1] })`. A
class of yours that extends `TransformationError` arrives as the `cause` of one. Any other error is a mistake in the
program, or has a cause outside it: let it become a 500.

For NestJS, copy [the pipe](https://github.com/kKen94/class-validator/blob/main/docs/nestjs.md#the-pipe) of
`@kken94/class-validator`. `@kken94/routing-controllers` answers so by itself.

## How do I send an error?

```typescript
import { instanceToPlain } from '@kken94/class-transformer';

class NotFoundError extends Error {
  override name = 'NotFoundError';

  toJSON() {
    return { name: this.name, message: this.message };
  }
}

const job = instanceToPlain({ error: new NotFoundError('No such file.'), cause: new RangeError('Too many.') });
// { error: { name: 'NotFoundError', message: 'No such file.' }, cause: {} }
```

An error gives `{}`, since its message may hold what a client must not read. A `toJSON()` on a class of yours, or a
`@Transform` on the property that holds the error, says what goes out.
