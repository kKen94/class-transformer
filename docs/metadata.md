# Metadata

For the authors of libraries: how to ask what the decorators of a class mean, how to add metadata, and the form in which
it is shared. An application needs none of this.

## Asking what the decorators mean

`defaultMetadataStorage`, exported from the package root, answers what the decorators say, for the libraries that
describe or check the same plain objects as the transformations, such as a generator of JSON Schemas. `findPlainPlace`
tells where a property is in the plain objects of a transformation, by the rules that the transformation itself follows:

```typescript
import { type AnyClass, defaultMetadataStorage, Expose, TransformationType } from '@kken94/class-transformer';

class Order {
  @Expose({ path: ['customer', 'fullName'] })
  customerName!: string;

  @Expose({ name: 'note', groups: ['staff'] })
  internalNote!: string;

  createdAt!: Date;
}

/** Where a request body has the properties of a class that a library knows, such as those with validation rules. */
function describeBody(cls: AnyClass, properties: string[], groups: string[] = []) {
  return properties.flatMap(property => {
    const place = defaultMetadataStorage.findPlainPlace(cls, property, TransformationType.PLAIN_TO_CLASS, { groups });
    return place === undefined ? [] : [`${property} at ${place.path.join('.')}`];
  });
}

describeBody(Order, ['customerName', 'internalNote', 'createdAt']);
// ['customerName at customer.fullName', 'createdAt at createdAt']
```

`findPlainPlace` takes the class, the name of the property in the class, the direction and the options of the
transformation, and gives `undefined` for a property that the transformation leaves out. When a
[condition](names-and-visibility.md#excluding-a-property-of-some-objects) may leave the property out of some objects,
the `conditional` of the place is true: a schema then does not require it. When a function of `@Transform` makes the
value, its `transformed` is true: the plain objects then need not have a value of the type of the property. A property
that no decorator names is answered as one that the instances have, since a field of a class leaves no trace. When a
naming policy gives two properties one name, it throws the `TypeError` of the transformation.

### The class of a property

`findDeclaredType` gives what the `@Type` of a property says before any value is there: the `type`, the class that its
function names whatever it receives, which may be `BigInt`, and the `collection` option. Ask it rather than the function
itself, which may choose the class from the value or from the context, and would answer with one of them: `type` is then
undefined. `findDiscriminator` tells how a value names its class: ask it for the property first, then for the class that
`findDeclaredType` gives. It lists what `plainToInstance` accepts there, with the `fallback`.

```typescript
import { type AnyClass, defaultMetadataStorage } from '@kken94/class-transformer';

/** Says which classes the values of a property can have. */
function describeClasses(cls: AnyClass, property: string) {
  const type = defaultMetadataStorage.findDeclaredType(cls, property)?.type;
  const discriminator =
    defaultMetadataStorage.findDiscriminator(cls, property) ?? (type && defaultMetadataStorage.findDiscriminator(type));
  if (discriminator === undefined) return type === undefined ? [] : [type.name];
  return discriminator.subTypes.map(({ name, value }) => `${value.name} when ${discriminator.property} is ${name}`);
}

describeClasses(Album, 'photos'); // ['Photo'] with @Type(() => Photo) on photos
```

An empty list without a `fallback` means that the class has a discriminator in its hierarchy that does not list it:
`plainToInstance` throws a `TypeError` for it.

### Every `@Expose`, and adding metadata

`getExposedMetadatas` gives every `@Expose` of the properties of a class and of its ancestors, whatever its direction,
its groups and its versions. What the methods give is yours: changing it changes no metadata. To add metadata, call the
decorator as a function:

```typescript
import { Expose } from '@kken94/class-transformer';

Expose({ name: 'uid' })(User.prototype, 'id'); // as @Expose({ name: 'uid' }) on User.id
```

Each copy of the library, such as its ESM and its CommonJS build, has a `defaultMetadataStorage` of its own, and all of
them read the same metadata: `clear()` forgets it for every copy. Standard decorators keep their metadata on the class,
so the storage reads it again when the class is next looked up.

## Data shared with other libraries

The decorators applied with `experimentalDecorators`, or called as functions, keep their metadata in plain data under
`Symbol.for('@kken94/class-transformer.metadata-storage.v2')` of the global object, shared by every copy of the library:
an object with `version: 2` and `entries`, a `WeakMap` that gives the entries of each class
(`ClassTransformerSharedData`). Its `revision` grows by one with every change, so that each copy knows when to forget
what it found: a library that adds an entry increments it. `clear()` puts a new `WeakMap` in `entries`, so read the
field each time. Standard decorators keep their entries on the class, under
`Symbol.for('@kken94/class-transformer.decorator-entries.v2')` of its decorator metadata.

The entries of a class are an array of `{ kind, metadata }` (`DecoratorEntry`), in the order in which its decorators
were applied, from the bottom one to the top one. The `kind` is `'type'`, `'transform'`, `'expose'`, `'exclude'` or
`'discriminator'`; the `metadata` has the `propertyName`, undefined for the class itself, the `options` of the decorator
and its function. A library may write entries in either place for the classes it makes, and they are read like those of
decorators: a class has those of the shared data, then those of its own decorator metadata. Entries in another shape
throw a `TypeError` that names the class.

```typescript
import type { ClassTransformerSharedData } from '@kken94/class-transformer';

const key = Symbol.for('@kken94/class-transformer.metadata-storage.v2');
const shared = Reflect.get(globalThis, key) as ClassTransformerSharedData;

class Made {}
shared.entries.set(Made, [{ kind: 'expose', metadata: { propertyName: 'id', options: { name: 'uid' } } }]);
shared.revision++;
```

With `@kken94/class-validator` 2 in the program, `plainToInstance` also writes in
[the data of that package](https://github.com/kKen94/class-validator/blob/main/docs/metadata.md#data-shared-between-copies)
the keys of the plain object that an instance did not take, for the classes that have rules.

### How the hierarchy of a class is read

- **`@Type`**: a property takes the one of the class, or else that of its nearest ancestor that has one.
- **`@Expose`**: in each direction, a property takes those that the class gives it for that direction, or else those of
  its nearest ancestor that gives it any. It uses the top one that applies.
- **`@Exclude`**: every one of the class and of its ancestors that applies leaves the property out, whatever `@Expose`
  says. One with a condition leaves it out of the objects for which the condition is true.
- **`@Transform`**: those of every class apply, the ancestors' first.
- **On the class**: the `@Exclude()` or `@Expose()` of the class itself that applies sets its strategy, or else that of
  its nearest ancestor that has one that applies.
- **`@Discriminator`**: the one of a hierarchy holds for all its classes.

### Versions of the data

The mapped types of `@kken94/class-validator` read and write this data. The `v2` of both keys is the version of the
data, not of the package: the data only gains optional fields, and data that its readers could not read would get new
keys, in a major version.
