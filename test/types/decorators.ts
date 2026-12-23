// The decorators with experimentalDecorators, and the values their functions receive.
import {
  Discriminator,
  Exclude,
  Expose,
  Transform,
  TransformInstanceToPlain,
  TransformPlainToInstance,
  Type,
} from '../../src/index.js';
import type { ClassTransformOptions, TransformFnParams, TypeHelpOptions } from '../../src/index.js';
import type { Equal } from './equal.js';

class Photo {
  url = '';
}

class Video {
  url = '';
}

@Exclude({ toPlainOnly: true, groups: ['guest'] })
export class Album {
  @Expose({ name: 'album_name' })
  // The value of a property comes from the data, of any type: it is checked before it is used as a string.
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value), { toClassOnly: true })
  name = '';

  // @ts-expect-error: the value is unknown until it is checked.
  @Transform(({ value }) => value.trim())
  title = '';

  // The type function receives the object that holds the value, whose values are unknown too.
  @Expose()
  @Type((options: TypeHelpOptions) => (options.object.kind === 'video' ? Video : Photo))
  cover: Photo | Video = new Photo();

  // A property takes several decorators of a kind, each with the groups, the versions and the direction it is for.
  @Expose({ name: 'secret_code', groups: ['admin'] })
  @Expose({ name: 'code', since: 1, until: 2 })
  @Exclude({ groups: ['guest'], since: 2, toPlainOnly: true })
  @Exclude({ until: 1, toClassOnly: true })
  password = '';

  // @ts-expect-error: @Exclude takes no name.
  @Exclude({ name: 'internal' })
  internal = '';

  @TransformInstanceToPlain()
  get summary(): Album {
    return this;
  }
}

// A discriminator is for the class that the others extend, which may be abstract, or for the values of a property.
@Discriminator({
  property: 'kind',
  subTypes: () => [
    { name: 'circle', value: Circle },
    { name: 2, value: Square },
  ],
  fallback: () => Square,
  keepDiscriminatorProperty: true,
})
export abstract class Shape {
  label = '';

  // The decorator of the class takes an abstract class, whose instances are those of its subclasses.
  @TransformPlainToInstance(Shape)
  static read(json: string): unknown {
    return JSON.parse(json);
  }
}

class Circle extends Shape {
  radius = 0;
}

class Square extends Shape {
  side = 0;
}

/** What the application gives as the context option. */
interface Session {
  isAdmin: boolean;
}

// The types that the functions state for their values, for the object that holds them and for the context: as the type
// of their argument, or as the type arguments of the decorator.
export class Order {
  @Transform(({ value }: TransformFnParams<string>) => value.trim())
  code = '';

  @Transform<number, Order, Session>(({ value, obj, context }) => (context.isAdmin ? value : obj.code.length))
  margin = 0;

  @Exclude({
    if: ({ value, obj, context }: TransformFnParams<string, Order, Session>) => value === obj.code || !context.isAdmin,
  })
  supplier = '';

  @Exclude<string, Order, Session>({ if: ({ value, obj, context }) => value === obj.code || !context.isAdmin })
  buyer = '';

  @Type(({ value, context }: TypeHelpOptions<{ kind?: string }, Session>) =>
    value.kind === 'video' && context.isAdmin ? Video : Photo,
  )
  cover: Photo | Video = new Photo();

  @Type<{ kind?: string }, Session>(({ value, context }) => (value.kind === 'video' && context.isAdmin ? Video : Photo))
  back: Photo | Video = new Photo();

  // @ts-expect-error: a number has no method trim.
  @Transform(({ value }: TransformFnParams<number>) => value.trim())
  total = 0;

  // @ts-expect-error: the session has no user.
  @Exclude<unknown, Order, Session>({ if: ({ context }) => context.user === undefined })
  note = '';

  // @ts-expect-error: the context is unknown until it is checked.
  @Exclude({ if: ({ context }) => context.isAdmin })
  internal = '';

  // @ts-expect-error: a condition returns a boolean, never a promise of one.
  @Exclude({ if: () => Promise.resolve(false) })
  later = '';
}

// BigInt, which is no constructor, is the class of the bigint values, wherever a class is named.
export class Transfer {
  @Type(() => BigInt)
  id = 0n;

  @Type(() => BigInt, { collection: Map })
  balances = new Map<string, bigint>();

  @Type(({ value }) => (typeof value === 'string' ? BigInt : Photo))
  target: bigint | Photo = 0n;

  // @ts-expect-error: Symbol is no constructor either, and no value converts to a symbol.
  @Type(() => Symbol)
  kind = Symbol('kind');

  @TransformPlainToInstance(BigInt)
  static lastId(): unknown {
    return '9007199254740993123';
  }
}

export class Drawing {
  @Type(() => Shape, { discriminator: { property: 'kind', subTypes: [{ name: 'circle', value: Circle }] } })
  main?: Shape;

  // @ts-expect-error: the discriminator of a property is an option of @Type.
  @Discriminator({ property: 'kind', subTypes: [] })
  other?: Shape;

  // @ts-expect-error: a subtype is a class that new instantiates.
  @Type(() => Shape, { discriminator: { property: 'kind', subTypes: [{ name: 'shape', value: Shape }] } })
  wrong?: Shape;
}

export const valueIsUnknown: Equal<TransformFnParams['value'], unknown> = true;
export const objIsRecord: Equal<TransformFnParams['obj'], Record<string, unknown>> = true;
export const typedValueIsUnknown: Equal<TypeHelpOptions['value'], unknown> = true;
export const propertyIsString: Equal<TypeHelpOptions['property'], string> = true;
export const contextIsUnknown: Equal<TransformFnParams['context'], unknown> = true;
export const typedContextIsUnknown: Equal<TypeHelpOptions['context'], unknown> = true;
export const optionsHoldTheContext: Equal<
  TransformFnParams<unknown, Order, Session>['options'],
  ClassTransformOptions<Session>
> = true;

// The decorators take classes whose constructor is private or protected too.
@Exclude({ toPlainOnly: true })
export class Coin {
  @Expose()
  readonly cents: number;

  private constructor(cents: number) {
    this.cents = cents;
  }

  static of(cents: number): Coin {
    return new Coin(cents);
  }
}

@Discriminator({ property: 'kind', subTypes: () => [] })
export abstract class Payment {
  @Type(() => Coin)
  amount: Coin;

  protected constructor(amount: Coin) {
    this.amount = amount;
  }
}
