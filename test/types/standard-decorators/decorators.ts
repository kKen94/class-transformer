// The decorators with the standard decorators of TypeScript 5.2 and later, which also apply to accessor fields.
import { Discriminator, Exclude, Expose, Transform, TransformInstanceToPlain, Type } from '../../../src/index.js';
import type { TransformFnParams, TypeHelpOptions } from '../../../src/index.js';

class Photo {
  url = '';
}

/** What the application gives as the context option. */
interface Session {
  isAdmin: boolean;
}

@Exclude({ toPlainOnly: true, groups: ['guest'] })
export class Album {
  @Expose({ name: 'album_name' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value), { toClassOnly: true })
  accessor name = '';

  // @ts-expect-error: the value is unknown until it is checked.
  @Transform(({ value }) => value.trim())
  title = '';

  @Expose()
  @Type(() => Photo)
  cover: Photo = new Photo();

  // The types that the functions state for their values.
  @Type(({ value, context }: TypeHelpOptions<{ url?: string }, Session>) =>
    value.url === undefined || context.isAdmin ? Photo : Object,
  )
  back: unknown = new Photo();

  // BigInt, which is no constructor, is the class of the bigint values.
  @Type(() => BigInt)
  accessor id = 0n;

  @Type(() => BigInt, { collection: Object })
  sizes: Record<string, bigint> = {};

  @Transform<number, Album, Session>(({ value, obj, context }) => (context.isAdmin ? value : obj.size))
  @Exclude({ if: ({ obj, context }: TransformFnParams<number, Album, Session>) => obj.size > 9 || !context.isAdmin })
  accessor margin = 0;

  // @ts-expect-error: a number has no method trim.
  @Transform(({ value }: TransformFnParams<number>) => value.trim())
  total = 0;

  // @ts-expect-error: a condition returns a boolean, never a promise of one.
  @Exclude({ if: () => Promise.resolve(false) })
  later = '';

  // A property takes several decorators of a kind, each with the groups, the versions and the direction it is for.
  @Expose({ name: 'secret_code', groups: ['admin'] })
  @Expose({ name: 'code', since: 1, until: 2 })
  @Exclude({ groups: ['guest'], since: 2, toPlainOnly: true })
  @Exclude({ until: 1, toClassOnly: true })
  password = '';

  // @ts-expect-error: @Exclude takes no name.
  @Exclude({ name: 'internal' })
  internal = '';

  @Expose()
  get size(): number {
    return 1;
  }

  @TransformInstanceToPlain()
  toJSON(): Album {
    return this;
  }

  // @ts-expect-error: @Type decorates fields, accessors, getters and setters, not methods.
  @Type(() => Photo)
  load(): void {}
}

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
