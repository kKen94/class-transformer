# Nested objects

How to turn the objects inside an object into instances of their classes: one class, one of several, a hierarchy, and
the items of arrays, Sets, Maps, records and generic classes. What happens to a value whose class is not yours, such as
an `ObjectId`, is in [Values of other libraries](values.md#values-of-other-libraries).

## One class

To transform nested objects, the library must know their class. TypeScript does not keep types at runtime, so you give
the class of each nested property with the `@Type` decorator:

```typescript
import { Type, plainToInstance } from '@kken94/class-transformer';

export class Photo {
  id!: number;
  filename!: string;
}

export class Album {
  id!: number;
  name!: string;

  @Type(() => Photo)
  photos!: Photo[];
}

const album = plainToInstance(Album, albumJson);
// album is an Album, and each element of album.photos is a Photo
```

### Instances of a subclass

`instanceToPlain` and `instanceToInstance` take the class of an instance from the instance. So an instance of a subclass
is written with its own decorators, and never shows a property that the class named by `@Type` leaves out. The fields
that the subclass adds go out too, unless the class named has `@Exclude()`. A getter or a method that only the subclass
exposes does not.

```typescript
import { Exclude, Expose, instanceToPlain, Type } from '@kken94/class-transformer';

@Exclude()
class PublicUser {
  @Expose()
  id = 1;
}

class Account extends PublicUser {
  @Expose()
  email = 'ada@example.com';
}

class Post {
  @Type(() => PublicUser)
  author: PublicUser = new Account();
}

const plainPost = instanceToPlain(new Post()); // { author: { id: 1 } }
```

To write all that the subclass exposes, give the property a [discriminator](#one-of-several-classes), or no `@Type`. An
instance of a class that does not extend the one named is transformed into that one: so an entity becomes the object of
a response.

## One of several classes

When a nested object can be of several classes, the data usually has a property that tells them apart. Give it to
`@Type` as the `discriminator`: the `property` that holds the name, and the `subTypes`, each with its class as `value`
and its `name`, a string or a number.

```json
{
  "id": 1,
  "name": "foo",
  "topPhoto": { "id": 9, "filename": "cool_whale.jpg", "depth": 1245, "__type": "underwater" }
}
```

```typescript
import { Type, plainToInstance } from '@kken94/class-transformer';

export abstract class Photo {
  id!: number;
  filename!: string;
}

export class Landscape extends Photo {
  panorama!: boolean;
}

export class Portrait extends Photo {
  person!: string;
}

export class UnderWater extends Photo {
  depth!: number;
}

export class Album {
  id!: number;
  name!: string;

  @Type(() => Photo, {
    discriminator: {
      property: '__type',
      subTypes: [
        { value: Landscape, name: 'landscape' },
        { value: Portrait, name: 'portrait' },
        { value: UnderWater, name: 'underwater' },
      ],
    },
  })
  topPhoto!: Landscape | Portrait | UnderWater;
}

const album = plainToInstance(Album, albumJson);
// album.topPhoto is an UnderWater, without the __type property
```

The same works for the elements of arrays and Sets and for the values of Maps and records, each with its own subtype.
With a discriminator, the type function is not called.

The instances leave out the discriminator property. To have it, for instance because a validation rule checks it, set
`keepDiscriminatorProperty: true`, as in [this recipe](recipes.md#how-do-i-validate-the-property-that-names-the-class).
The plain object always keeps it: a transformation never changes the values it is given.

### A name that is unknown or missing

`plainToInstance` refuses an object whose name is missing, or is none of those listed, with a `DiscriminatorError`. Its
`path` has the keys that lead to the name in the plain object, and its `names` those that are accepted there. The
message says both, and never holds the value received: a server can send it to its client.

```typescript
import { DiscriminatorError, plainToInstance } from '@kken94/class-transformer';

try {
  plainToInstance(Album, albumJson);
} catch (error) {
  if (error instanceof DiscriminatorError) {
    // answer 400 Bad Request with error.message, such as:
    // topPhoto.__type must be one of the following values: landscape, portrait, underwater
  }
}
```

[This recipe](recipes.md#how-do-i-answer-400-to-a-wrong-body) answers so to every error that a body causes.

To take the objects with another name too, give the discriminator a `fallback`, such as `fallback: () => UnknownPhoto`:
they become instances of its class. A value that is no object, such as `null` or a string, stays as it is, for the
validation to reject, and an instance of one of the classes listed needs no name.

When a `@Transform` function or `createInstance` calls `plainToInstance` for a value, and it fails so, the error gets
the keys that lead to the value, and the first error as its `cause`.

### The name in the output

`instanceToPlain` writes the name of the class on the plain objects it makes, never on the instances, whatever the
decorators and the options say of the property:

- A class listed under several names gets the one that the instance holds, as an instance made with
  `keepDiscriminatorProperty` does, or else the first.
- An instance of a subclass that is not listed goes by the name of its nearest ancestor that is, and leaves out what
  this one leaves out. The fields that it adds go out: list the subclass, or give these fields `@Exclude()`.
- For an instance of any other class it throws a `TypeError`, unless it is one of the `fallback`, which is written with
  the name that it holds, if any.
- A plain object keeps the name that it holds, and follows the decorators of the class that this names.

`instanceToInstance` keeps the class of every instance, listed or not, and makes of a plain object an instance of the
class that it names.

### Classes in other files

`subTypes` also takes a function that returns the list, for classes defined later or in modules that import each other;
for a class and its subclasses in files of their own, see [A hierarchy in several files](#a-hierarchy-in-several-files).
The function is called once, when a value first needs it, and so is that of `fallback`.

## A discriminator on the class

For a hierarchy of classes, put `@Discriminator` on the class that the others extend. It takes the options of the
discriminator above, and `keepDiscriminatorProperty`, and holds wherever a value has that class: for `plainToInstance`
itself, and for every property whose type is the class.

```typescript
import { Discriminator, instanceToPlain, plainToInstance, Type } from '@kken94/class-transformer';

@Discriminator({
  property: 'type',
  subTypes: () => [
    { value: Dog, name: 'dog' },
    { value: Cat, name: 'cat' },
  ],
})
export abstract class Animal {
  name!: string;
}

export class Dog extends Animal {
  barks!: boolean;
}

export class Cat extends Animal {
  lives!: number;
}

export class Zoo {
  @Type(() => Animal)
  animals!: Animal[];
}

const dog = plainToInstance(Animal, { type: 'dog', name: 'Rex', barks: true }); // a Dog
const plainDog = instanceToPlain(dog); // { name: 'Rex', barks: true, type: 'dog' }
```

`subTypes` is a function here, since the subclasses are defined after the class that they extend. List every class that
the values can have, the one with the decorator too when it has instances of its own. `plainToInstance` asked for a
class of the hierarchy that is not listed throws a `TypeError` that names it, and so does `instanceToPlain` given an
instance of one, unless an ancestor of its is listed, whose name it then takes.

A subclass accepts its own name, and those of the classes that extend it: `plainToInstance(Dog, { type: 'cat' })` throws
a `DiscriminatorError`. When it accepts no other class, the name may be missing: `plainToInstance(Dog, {})` is a `Dog`.
The `fallback` counts only where its class is the one asked for, or extends it.

`instanceToPlain` writes the name wherever the instance is, in a property without `@Type` too. A hierarchy of classes
takes one `@Discriminator`: with two, the first use of the class throws a `TypeError`. The `discriminator` that the
`@Type` of a property gives comes before the one of the class, and so does its `keepDiscriminatorProperty`.

### A hierarchy in several files

The example above works because its classes are in one file. When each has a file of its own, the file of `Animal` would
import those of `Dog` and `Cat`, which import it to extend `Animal`: the program fails when it starts, whatever
`subTypes` is, since a class cannot extend one that is not defined yet. Leave the decorator out of the file of `Animal`,
and call it as a function in another file, which imports them all:

<!-- not compiled: it imports the files of the example -->

```typescript
// animals.ts
import { Discriminator } from '@kken94/class-transformer';
import { Animal } from './animal.js';
import { Cat } from './cat.js';
import { Dog } from './dog.js';

Discriminator({
  property: 'type',
  subTypes: [
    { value: Dog, name: 'dog' },
    { value: Cat, name: 'cat' },
  ],
})(Animal);

export { Animal, Cat, Dog };
```

Import the classes from this file everywhere else, so that no transformation runs before the call.

## Choosing the class from the value

When the data has no name for its classes, the type function can tell them apart. It receives the `value`, the `object`
that holds the property, the `newObject` being built, the name of the `property` and the
[`context`](transforms.md#giving-the-functions-a-context) of the transformation. Read `object` rather than `newObject`:
it is whole, while the async functions fill the new object only up to the first property that they wait for.

```typescript
import { plainToInstance, Type } from '@kken94/class-transformer';

class TextBlock {
  text!: string;
}

class ImageBlock {
  url!: string;
}

class Page {
  @Type(({ value }) => (typeof value === 'object' && value !== null && 'url' in value ? ImageBlock : TextBlock))
  blocks!: (TextBlock | ImageBlock)[];
}

const page = plainToInstance(Page, { blocks: [{ text: 'Rome' }, { url: 'rome.jpg' }] });
// page.blocks holds a TextBlock and an ImageBlock
```

A function that reads the `value` is asked for each element of an array, a `Set`, a `Map` or a record, in nested arrays
too. One that does not, such as `() => Photo`, is asked once for the property. The function may return a class with
`@Discriminator`.

- In `plainToInstance` the value is what the client sent, of any type: check it, as above, before you read a property of
  it. In `instanceToPlain` it is what the `@Transform` functions made of the value.
- Read it by its name: a copy of the options made by spreading them does not hold it.
- A collection without elements shows an undefined value. What the function then returns or throws is dropped.

Such a function belongs to a property. For the value that you give to `plainToInstance`, choose the class yourself: put
the choice in a function of its own, such as `blockClassOf`, and call `plainToInstance(blockClassOf(json), json)`.

A JSON Schema cannot show the classes that such a function chooses. A discriminator puts them in the document, and so
does a rule of `@kken94/class-validator` such as
`@AnyOf([[IsInstance(ImageBlock), ValidateNested()], [IsInstance(TextBlock), ValidateNested()]])`.

## Arrays, Sets, Maps and records

For an array, `@Type` gives the class of its elements:

```typescript
import { Type } from '@kken94/class-transformer';

export class Photo {
  id!: number;

  name!: string;

  @Type(() => Album)
  albums!: Album[];
}
```

The elements may have several classes, each told by a name in it or by the type function (see
[One of several classes](#one-of-several-classes)). The lists of other libraries have rules of their own (see
[Values of other libraries](values.md#values-of-other-libraries)).

For a `Set`, a `Map` or a subclass of `Array`, also give the collection with the `collection` option. A `Map` is built
from the keys of the plain object.

```typescript
import { Type } from '@kken94/class-transformer';

export class Skill {
  name!: string;
}

export class Weapon {
  name!: string;
  range!: number;
}

export class AlbumCollection extends Array<Album> {
  // custom array methods
}

export class Player {
  name!: string;

  @Type(() => Skill, { collection: Set })
  skills!: Set<Skill>;

  @Type(() => Weapon, { collection: Map })
  weapons!: Map<string, Weapon>;

  @Type(() => Album, { collection: AlbumCollection })
  albums!: AlbumCollection;
}
```

With `experimentalDecorators`, `emitDecoratorMetadata` and reflect-metadata, the library also reads the collection from
the declared type, so `collection` can be left out.

`instanceToPlain` turns Sets and arrays into arrays, and Maps into plain objects. `instanceToInstance` copies each
collection into a new one of its class: see [Copies of collections](options.md#copies-of-collections).

`plainToInstance` fills an instance of a subclass, such as `AlbumCollection`, with the elements or entries of the plain
value only. Its other properties keep what its constructor or
[`createInstance`](options.md#classes-whose-constructors-need-arguments) gives them.

### Records

A record is a plain object whose values all have one type. Give it `collection: Object`: each value is transformed to
the type, as the elements of an array are, and the keys stay as they are.

```typescript
import { Type } from '@kken94/class-transformer';

export class Gallery {
  @Type(() => Photo, { collection: Object })
  photosByName!: Record<string, Photo>;
}
```

Without the option, such a property holds a plain object like any other: TypeScript records the declared type `Object`
for interfaces and unions too, so it cannot tell a record. A value that is no record, such as an array, a `Map` or a
string, is transformed as a value without a type, for the validation to reject. A record keeps the keys whose value is
`undefined` or `null`, whatever `exposeUnsetFields` and `exposeNullFields` say.

### When the value is no collection

Only an array or a `Set` fills an array or a `Set`, so that an object such as `{ "4294967294": "x" }` cannot become an
array of four billion elements. A property that holds one of them transforms any other object as one element: with
`@Type(() => Photo) photos!: Photo[]`, the value `{ "id": 1 }` becomes a `Photo`, not an array. Validate that the
property holds an array, such as with `@IsArray()` of class-validator, to refuse it.

The holes of a sparse array are left out.

### Keys

Keys are data, whatever their name. A `Map` keeps every entry, and a plain object or a record keeps keys such as
`constructor` and `toString`, but for `__proto__`, which would set its prototype. Only an instance of a class keeps its
methods and getters instead of the values of the plain object. A property named `constructor`, which JSON can give an
instance, never changes its class.

What every object inherits is no value of it: a property named `toString` is missing from `{}`.

## Generic classes

TypeScript does not keep type arguments at runtime, so `@Type` cannot read the `T` of a generic class. A function that
makes a class for each element type works instead:

```typescript
import { plainToInstance, Type, type ClassConstructor } from '@kken94/class-transformer';

function pageOf<T>(itemType: ClassConstructor<T>) {
  class Page {
    total!: number;

    @Type(() => itemType)
    items!: T[];
  }
  return Page;
}

const UserPage = pageOf(User);
const page = plainToInstance(UserPage, { total: 1, items: [{ name: 'Umed' }] });
// each element of page.items is a User
```

Make each class once, at module level, and reuse it: every call makes another class, whose decorators the library reads
again. The metadata keeps none of them alive.

When another property says what the items are, one class is enough: its type function reads the `object` that holds
them, in `plainToInstance` the plain one.

```typescript
import { plainToInstance, Type } from '@kken94/class-transformer';

class Page<T> {
  kind!: string;

  @Type(({ object }) => (object.kind === 'photos' ? Photo : User))
  items!: T[];
}

const photos = plainToInstance(Page<Photo>, { kind: 'photos', items: [{ id: 1 }] });
// each element of photos.items is a Photo
```
