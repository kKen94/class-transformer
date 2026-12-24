# Transforms

How to change a value with a function of your own, give that function what it needs, and write what getters and methods
return. For the conversions to a `Date`, a number or a `URL`, `@Type` is enough: see
[Conversions](values.md#conversions).

## Changing a value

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

| Property  | What it holds                                                                                        |
| --------- | ---------------------------------------------------------------------------------------------------- |
| `value`   | the value of the property                                                                            |
| `key`     | the name of the property in the class                                                                |
| `obj`     | the source object that holds the property                                                            |
| `type`    | the direction of the transformation, a value of `TransformationType`                                 |
| `options` | the options given to the transformation                                                              |
| `context` | the [`context` option](#giving-the-functions-a-context) of the transformation; undefined without it  |
| `signal`  | the `signal` option of an [async transformation](#async-transformations); undefined in the sync ones |

`value` has the type `unknown`, and so have the values of `obj`, a `Record<string, unknown>`: they come from the data,
which may hold anything, so check a value before using it, as the example above does.

- In `plainToInstance` the `value` is already converted to the class of `@Type`. In `instanceToPlain` it is not
  converted yet.
- In `plainToInstance`, a property with `@Expose` that the plain object lacks gives [its default](values.md#defaults).
- In the async functions, a property that holds a promise gives the value it resolves to.
- A function that returns `undefined` keeps the key. To leave a property out, use
  [`@Exclude({ if })`](names-and-visibility.md#excluding-a-property-of-some-objects).

### Order and options

Several `@Transform` decorators on a property run from the top one to the bottom one, each receiving what the one above
returned. Decorators are usually applied the other way, from the bottom one up. `@Transform` also takes the `groups`,
`since`, `until`, `toClassOnly` and `toPlainOnly` options.

### Types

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
functions of `@Transform` and `@Type` and the
[conditions of `@Exclude`](names-and-visibility.md#excluding-a-property-of-some-objects) receive it, at any depth and in
every transformation:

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

## Getters, methods and functions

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

- `instanceToPlain` calls the function with the object as `this`, and transforms what it returns as the value of the
  property, with its `@Type`. `instanceToPlainAsync` waits for the promise of an async method.
- The `@Transform` functions of the property run before, and receive the function itself.
- A class that a property holds is left out with `@Expose()` too, since only `new` calls it. With `ignoreDecorators` no
  function is called.
- A nested plain object, a `Map` and a record are written without the functions in them. In an array or a `Set` a
  function keeps its place, where `JSON.stringify` writes `null`.
- `plainToInstance` and `instanceToInstance` keep functions as they are.

## Transforming what a method returns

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

## Async transformations

`plainToInstanceAsync`, `instanceToPlainAsync` and `instanceToInstanceAsync` take the same arguments as
[the functions without `Async`](options.md), and return a promise of their result. They wait for every promise they
meet, held by a value or returned by a `@Transform` function, and transform what it resolves to with the type of its
place: a lazy relation that holds a promise of a `Photo` becomes a `Photo`. They wait for all of them at once, and write
the values in the order of the properties, whatever the order in which the promises resolve: a setter receives its value
once those before it have come. The first rejection rejects the call.

```typescript
import { plainToInstanceAsync } from '@kken94/class-transformer';

const album = await plainToInstanceAsync(Album, albumJson, { signal: AbortSignal.timeout(1000) });
```

The `signal` option aborts the work: the promise rejects with the reason of the signal, and `AbortSignal.timeout` sets a
time limit. The `@Transform` functions receive the signal as their `signal`, to stop their own work.

The sync functions cannot wait. They leave a promise as a promise of its value, transformed with the type of its place,
and throw a `TypeError` when a `@Transform` function returns a promise other than the one it received.
