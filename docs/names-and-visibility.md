# Names and visibility

Which properties go in and out, and under which names: `@Expose`, `@Exclude`, naming policies, groups, versions and
strategies. What a getter or a method gives to the plain object is in
[Getters, methods and functions](transforms.md#getters-methods-and-functions).

| You want to                                     | Use                                                                        |
| ----------------------------------------------- | -------------------------------------------------------------------------- |
| rename a property                               | [`@Expose({ name })`](#names)                                              |
| write every property in snake_case              | [`namingPolicy`](#naming-policies)                                         |
| hide a property                                 | [`@Exclude()`](#excluding-a-property)                                      |
| hide it in the answers, and accept it in a body | [`@Exclude({ toPlainOnly: true })`](#one-direction-only)                   |
| send only what you list                         | [`@Exclude()` on the class](#excluding-by-default)                         |
| show it to some users only                      | [groups](#groups), or [a condition](#excluding-a-property-of-some-objects) |
| drop what a client adds to a body               | [`excludeExtraneousValues`](#keeping-only-the-declared-properties)         |

## Names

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

### Several names for a property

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
be used. When none of them applies, the property is left out.

A subclass that gives the property an `@Expose` replaces all those of its ancestors for the same direction, and keeps
those for the other one.

`plainToInstance` drops a key that is the name of an `@Expose` of its direction that it does not use, such as
`full_address` without the group `staff`: it would otherwise copy the key to the instance, as any key that the class
does not know. The key fills a property of that name only when the class has one, with a decorator or on its new
instances.

### An older name

A property is read under one name. To read it under an older one too, look for it in a `@Transform` function:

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

### One name for several properties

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

### A name inside another object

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

The path is a list of keys, so that a key may contain a dot:

- In `plainToInstance`, a key missing on the way, or an object on the way that is not a plain object, counts as a
  missing property, which keeps its default. The first key, here `customer`, is not copied as a property of its own,
  unless a property of the class has that name.
- In `instanceToPlain`, the properties whose paths start alike share the nested object. Two properties that would take
  one place throw a `TypeError` that names both.
- `instanceToInstance` keeps the names of the class.
- A path has two keys or more, each a string other than `''`, `__proto__`, `constructor` and `prototype`. It goes
  without the `name` option, on properties only. Any other path throws a `TypeError` when the class is defined.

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
function reads a plain name back. In `plainToInstance`:

- A plain key goes to the property whose plain name it is. The properties that a policy knows are those with the
  decorators of this library or with the rules of `@kken94/class-validator`, and those that a new instance has (see
  [Class fields](values.md#class-fields)).
- A key that spells a property as the class does, such as `userId` here, is left out, so that each property has one
  spelling.
- Any other key goes to the property that `toClass` names, or stays as it is without `toClass`.
- The plain name of a property that the transformation leaves out is dropped, unless another property has it.

Two properties with one plain name, such as `userId` and `userID`, throw a `TypeError` that names both, unless an
`@Expose` gives that name to each, or the transformation leaves one of them out.

The policy applies to the properties of classes only: the keys of Maps, of records and of plain objects without a class
are data, and keep their names. `@Expose({ name })` and `@Expose({ path })` name their properties themselves, and
`instanceToInstance` keeps the names of the class. The errors of class-validator name the properties of the class, such
as `userId`, unless its `propertyPath` option gives the names of the client.

`snakeCaseNaming` puts an underscore before a capital letter that follows a lowercase letter or a digit, and before the
last capital of a run that a lowercase letter follows, then writes the name in lowercase: `XMLHttpRequest` becomes
`xml_http_request`, and `addressLine1` becomes `address_line1`. Its `toClass` removes an underscore between a letter or
a digit and a lowercase letter, and writes that letter as a capital, so a run of capitals comes back as a word:
`xml_http_request` becomes `xmlHttpRequest`.

## Excluding a property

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
subclasses too. Its options tell when it applies: for some objects, as below, in [one direction](#one-direction-only),
for some [groups](#groups) or in some [versions](#versions).

`plainToInstance` drops what a client sends for such a property, without an error. To answer with one, validate the
instance with the [`forbidNonWhitelisted`][forbid-non-whitelisted] option of `@kken94/class-validator`, which knows the
keys that were dropped.

### Excluding a property of some objects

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

The condition receives what a [`@Transform` function](transforms.md#changing-a-value) receives. It is asked before these
functions and before the conversion of `@Type`, with the `value` that the object holds: in the async functions, what a
promise resolves to. It must return a boolean: one that returns a promise makes the transformation throw a `TypeError`.
It is for properties: `@Exclude({ if })` on a class throws one when the class is defined.

In `plainToInstance` the object is what a client sent, so do not let it decide what the client may set. Let the
[`context`](transforms.md#giving-the-functions-a-context) decide, which your code gives:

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
such values, make them [without the constructor](options.md#classes-whose-constructors-need-arguments).

## One direction only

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

## Excluding by default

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

### Options on a class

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

### The `strategy` option

To set the strategy for one transformation, without decorating the class:

```typescript
import { instanceToPlain } from '@kken94/class-transformer';

const plainUser = instanceToPlain(user, { strategy: 'excludeAll' });
```

To change the strategy for the value of one property, such as one whose class you cannot decorate, transform it with a
[`@Transform` function](transforms.md#changing-a-value):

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

The decorator of a class comes before the option, so a nested class with `@Expose()` keeps all its properties.

### Objects without a class

An object without a class, such as the document of a JSON column, is data. It keeps all its keys, at any depth, with
`strategy` and with `excludeExtraneousValues`, and the instances in it follow their own decorators.

So `plainToInstance` lets through whatever object a client sends for an exposed property without a type, such as
`{ "$gt": "" }` in the place of a string. Give the property a rule of class-validator, a `@Type` or a `@Transform`.

## Groups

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

### Several groups together

One of the groups of a decorator is enough for it to apply. To ask for several of them together, read the groups of the
transformation in a [condition](#excluding-a-property-of-some-objects):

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

## Versions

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

## Prefixes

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

## Keeping only the declared properties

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

`id` is there, holding `undefined`, since every field is a property of new instances:
[Class fields](values.md#class-fields) says how to leave such fields out.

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

The declared properties are those that a new instance has: its fields (see [Class fields](values.md#class-fields)) and
the properties that its constructor sets. To learn them, `instanceToPlain` makes an instance of each class once per
transformation, with [`createInstance`](options.md#classes-whose-constructors-need-arguments) when the options give it.
Without it, a class whose constructor throws without arguments declares none.

[forbid-non-whitelisted]: https://github.com/kKen94/class-validator/blob/main/docs/conditions.md#whitelisting
