// The types of the transform functions and of the methods of ClassTransformer: what they take, and what they return,
// as the examples of the guides use them.
import {
  Type,
  Discriminator,
  ClassTransformer,
  instanceToInstance,
  instanceToInstanceAsync,
  instanceToPlain,
  instanceToPlainAsync,
  plainToInstance,
  plainToInstanceAsync,
} from '../../src/index.js';
import type {
  AnyClass,
  AsyncTransformOptions,
  ClassConstructor,
  ClassTransformOptions,
  PlatformAbortSignal,
} from '../../src/index.js';
import type { Equal } from './equal.js';

class User {
  name = '';
}

class Admin extends User {
  level: number;

  constructor(level: number) {
    super();
    this.level = level;
  }
}

abstract class Person {
  name = '';
}

declare const plain: { name: string };
declare const maybePlain: { name: string } | null;
declare const plains: { name: string }[];
declare const readonlyPlains: readonly { name: string }[];
declare const json: string;
declare const body: unknown;
const transformer = new ClassTransformer();

// plainToInstance makes an instance from an object, and an array of instances from an array, mutable or read-only.
export const one = plainToInstance(User, plain);
export const many = plainToInstance(User, plains);
export const manyFromReadonly = plainToInstance(User, readonlyPlains);
export const oneIsUser: Equal<typeof one, User> = true;
export const manyAreUsers: Equal<typeof many, User[]> = true;
export const readonlyGivesUsers: Equal<typeof manyFromReadonly, User[]> = true;

// null and undefined come back as they are, which the result type tells.
export const maybeOne = plainToInstance(User, maybePlain);
export const nullComesBack: Equal<typeof maybeOne, User | null> = true;

// The casts of the guides: what JSON.parse returns is cast to an object or to an array.
export const fromJson = plainToInstance(User, JSON.parse(json) as object);
export const manyFromJson = plainToInstance(User, JSON.parse(json) as unknown[]);
export const jsonObjectGivesUser: Equal<typeof fromJson, User> = true;
export const jsonArrayGivesUsers: Equal<typeof manyFromJson, User[]> = true;

// A value of type unknown is narrowed to an object first: typeof also lets null through, which comes back.
// @ts-expect-error: a class whose instances are objects takes no value of type unknown.
plainToInstance(User, body);
// @ts-expect-error: nor a string.
plainToInstance(User, 'Umed');
export const fromBody = typeof body === 'object' ? plainToInstance(User, body) : undefined;
export const narrowedBody: Equal<typeof fromBody, User | null | undefined> = true;

// The built-in classes take values of any type, and may leave a value they cannot convert as it is.
export const date = plainToInstance(Date, '2026-12-16T10:00:00Z');
export const numbers = plainToInstance(Number, ['1', '2'] as const);
export const dateIsUnknown: Equal<typeof date, unknown> = true;
export const numbersAreUnknown: Equal<typeof numbers, unknown[]> = true;
// @ts-expect-error: the result of a built-in class may not be an instance of it.
export const notADate: Date = plainToInstance(Date, 'not a date');

// BigInt is one of them, though no constructor.
export const bigint = plainToInstance(BigInt, '9007199254740993123');
export const bigints = transformer.plainToInstance(BigInt, ['1', 2] as const);
export const asyncBigint = transformer.plainToInstanceAsync(BigInt, '1');
export const asyncBigints = plainToInstanceAsync(BigInt, ['1', 2] as const);
export const bigintIsUnknown: Equal<typeof bigint, unknown> = true;
export const bigintsAreUnknown: Equal<typeof bigints, unknown[]> = true;
export const asyncBigintIsUnknown: Equal<typeof asyncBigint, Promise<unknown>> = true;
export const asyncBigintsAreUnknown: Equal<typeof asyncBigints, Promise<unknown[]>> = true;

// Date and its subclasses are known by the static methods of Date: parse, UTC and now.
class Moment extends Date {}
export const moment = plainToInstance(Moment, '2026-12-16T10:00:00Z');
export const moments = plainToInstance(Moment, [0, 1] as const);
export const asyncMoment = plainToInstanceAsync(Moment, 0);
export const momentIsUnknown: Equal<typeof moment, unknown> = true;
export const momentsAreUnknown: Equal<typeof moments, unknown[]> = true;
export const asyncMomentIsUnknown: Equal<typeof asyncMoment, Promise<unknown>> = true;

// URL and its subclasses are known by the static methods that the declarations of the web and of Node.js give them,
// as the class below does: these tests compile without either, as the declarations of the library do.
declare class WebURL {
  constructor(url: string | WebURL, base?: string | WebURL);
  readonly href: string;
  static canParse(url: string | WebURL, base?: string | WebURL): boolean;
  static createObjectURL(object: object): string;
  static parse(url: string | WebURL, base?: string | WebURL): WebURL | null;
  static revokeObjectURL(url: string): void;
}
class Link extends WebURL {}
export const url = plainToInstance(WebURL, 'https://example.com');
export const links = plainToInstance(Link, ['https://example.com'] as const);
export const asyncURL = plainToInstanceAsync(WebURL, 'https://example.com');
export const urlIsUnknown: Equal<typeof url, unknown> = true;
export const linksAreUnknown: Equal<typeof links, unknown[]> = true;
export const asyncURLIsUnknown: Equal<typeof asyncURL, Promise<unknown>> = true;

// A class of yours whose constructor takes a string still makes its instances from objects, and so does one with a
// static canParse method but without the other static methods of URL, or with a static parse method but without the
// other static methods of Date.
class Email {
  readonly address: string;

  constructor(address: string) {
    this.address = address;
  }
}
class Slug {
  readonly text: string;

  constructor(text: string) {
    this.text = text;
  }

  static canParse(text: string): boolean {
    return /^[a-z-]+$/.test(text);
  }
}
class Version {
  readonly major: number;

  constructor(major: number) {
    this.major = major;
  }

  static parse(text: string): number {
    return Number.parseInt(text, 10);
  }
}
// @ts-expect-error: a class whose instances are objects takes no string.
plainToInstance(Email, 'ada@example.com');
// @ts-expect-error: nor one with a static canParse method.
plainToInstance(Slug, 'a-slug');
// @ts-expect-error: nor one with a static parse method.
plainToInstance(Version, '2');
export const email = plainToInstance(Email, plain);
export const slugs = plainToInstance(Slug, plains);
export const emailIsEmail: Equal<typeof email, Email> = true;
export const slugsAreSlugs: Equal<typeof slugs, Slug[]> = true;

// A class whose constructor takes parameters is a class too, and so is an abstract one: with @Discriminator, the plain
// object names the subclass to make.
export const admin = plainToInstance(Admin, plain);
export const adminIsAdmin: Equal<typeof admin, Admin> = true;
export const adminClass: ClassConstructor<Admin> = Admin;
export const person = plainToInstance(Person, plain);
export const people = plainToInstance(Person, readonlyPlains);
export const maybePerson = plainToInstance(Person, maybePlain);
export const personIsPerson: Equal<typeof person, Person> = true;
export const peopleArePeople: Equal<typeof people, Person[]> = true;
export const maybePersonMayBeNull: Equal<typeof maybePerson, Person | null> = true;
export const personClass: AnyClass<Person> = Person;
// @ts-expect-error: only a class that new instantiates is a ClassConstructor.
export const personConstructor: ClassConstructor<Person> = Person;
// @ts-expect-error: an abstract class takes no string either.
plainToInstance(Person, 'Umed');

// instanceToPlain gives plain objects, whose values have no known type.
declare const user: User;
declare const users: readonly User[];
export const plainUser = instanceToPlain(user);
export const plainUsers = instanceToPlain(users);
export const plainIsRecord: Equal<typeof plainUser, Record<string, unknown>> = true;
export const plainsAreRecords: Equal<typeof plainUsers, Record<string, unknown>[]> = true;
// @ts-expect-error: a value of a plain object is unknown until it is checked.
plainUser.name.toUpperCase();

// instanceToInstance gives the class of what it is given, and an array for a read-only array.
export const copy = instanceToInstance(user);
export const copies = instanceToInstance(users);
export const copyIsUser: Equal<typeof copy, User> = true;
export const copiesAreUsers: Equal<typeof copies, User[]> = true;

// The copy of an instance of a subclass of Array is an instance of it too, and the one of a tuple the same tuple.
class Page extends Array<User> {
  total = 0;
}
declare const page: Page;
declare const pair: [User, Date];
export const pageCopy = instanceToInstance(page);
export const pairCopy = instanceToInstance(pair);
export const pageCopyIsPage: Equal<typeof pageCopy, Page> = true;
export const pairCopyIsPair: Equal<typeof pairCopy, [User, Date]> = true;
// The type argument is the one of the elements, or the one of the array.
export const elementArgument = instanceToInstance<User>([user]);
export const arrayArgument = instanceToInstance<User[]>([user]);
export const elementArgumentGivesUsers: Equal<typeof elementArgument, User[]> = true;
export const arrayArgumentGivesUsers: Equal<typeof arrayArgument, User[]> = true;

// The methods of ClassTransformer have the same types.
export const methodOne: Equal<ReturnType<typeof transformer.plainToInstance<User, typeof plain>>, User> = true;
export const methodMany = transformer.plainToInstance(User, readonlyPlains);
export const methodPlain = transformer.instanceToPlain(users);
export const methodCopy = transformer.instanceToInstance(users);
export const methodManyAreUsers: Equal<typeof methodMany, User[]> = true;
export const methodPlainsAreRecords: Equal<typeof methodPlain, Record<string, unknown>[]> = true;
export const methodCopiesAreUsers: Equal<typeof methodCopy, User[]> = true;
export const methodPerson = transformer.plainToInstance(Person, plain);
export const methodPersonIsPerson: Equal<typeof methodPerson, Person> = true;
export const methodPageCopy = transformer.instanceToInstance(page);
export const methodPageCopyIsPage: Equal<typeof methodPageCopy, Page> = true;
// @ts-expect-error: the method takes no value of type unknown either.
transformer.plainToInstance(User, body);

// The async functions and methods return promises of what the sync ones return.
export const asyncOne = plainToInstanceAsync(User, plain);
export const asyncMany = plainToInstanceAsync(User, readonlyPlains);
export const asyncMaybe = plainToInstanceAsync(User, maybePlain);
export const asyncDate = plainToInstanceAsync(Date, '2026-12-16T10:00:00Z');
export const asyncPlain = instanceToPlainAsync(user);
export const asyncPlains = instanceToPlainAsync(users);
export const asyncCopy = instanceToInstanceAsync(user);
export const asyncCopies = instanceToInstanceAsync(users);
export const asyncOneIsUser: Equal<typeof asyncOne, Promise<User>> = true;
export const asyncManyAreUsers: Equal<typeof asyncMany, Promise<User[]>> = true;
export const asyncMaybeIsUser: Equal<typeof asyncMaybe, Promise<User | null>> = true;
export const asyncDateIsUnknown: Equal<typeof asyncDate, Promise<unknown>> = true;
export const asyncPlainIsRecord: Equal<typeof asyncPlain, Promise<Record<string, unknown>>> = true;
export const asyncPlainsAreRecords: Equal<typeof asyncPlains, Promise<Record<string, unknown>[]>> = true;
export const asyncCopyIsUser: Equal<typeof asyncCopy, Promise<User>> = true;
export const asyncCopiesAreUsers: Equal<typeof asyncCopies, Promise<User[]>> = true;
export const asyncPageCopy = instanceToInstanceAsync(page);
export const asyncPageCopyIsPage: Equal<typeof asyncPageCopy, Promise<Page>> = true;
export const asyncPerson = plainToInstanceAsync(Person, plain);
export const asyncMethodPeople = transformer.plainToInstanceAsync(Person, plains);
export const asyncPersonIsPerson: Equal<typeof asyncPerson, Promise<Person>> = true;
export const asyncMethodPeopleArePeople: Equal<typeof asyncMethodPeople, Promise<Person[]>> = true;
export const asyncMethodMany = transformer.plainToInstanceAsync(User, readonlyPlains);
export const asyncMethodPlain = transformer.instanceToPlainAsync(users);
export const asyncMethodCopy = transformer.instanceToInstanceAsync(user);
export const asyncMethodManyAreUsers: Equal<typeof asyncMethodMany, Promise<User[]>> = true;
export const asyncMethodPlainsAreRecords: Equal<typeof asyncMethodPlain, Promise<Record<string, unknown>[]>> = true;
export const asyncMethodCopyIsUser: Equal<typeof asyncMethodCopy, Promise<User>> = true;
export const asyncMethodPageCopy = transformer.instanceToInstanceAsync(page);
export const asyncMethodPageCopyIsPage: Equal<typeof asyncMethodPageCopy, Promise<Page>> = true;
// @ts-expect-error: the async functions take no value of type unknown either.
void plainToInstanceAsync(User, body);
// @ts-expect-error: nor a string.
void plainToInstanceAsync(User, 'Umed');
// The signal option is for the async functions only.
declare const signal: PlatformAbortSignal;
export const aborted = plainToInstanceAsync(User, plain, { signal });
// @ts-expect-error: the sync functions take no signal.
plainToInstance(User, plain, { signal });

// The context may be of any type. An application that gives it a type states it on the options.
interface Session {
  isAdmin: boolean;
}
declare const session: Session;
export const options: ClassTransformOptions<Session> = { context: session };
export const asyncOptions: AsyncTransformOptions<Session> = { context: session, signal };
export const withContext = [
  plainToInstance(User, plain, options),
  instanceToPlain(user, options),
  instanceToInstance(user, { context: 'a session' }),
  plainToInstanceAsync(User, plain, asyncOptions),
];
// @ts-expect-error: the context stated is a session.
export const wrongOptions: ClassTransformOptions<Session> = { context: 'a session' };

// The direction tells which plain objects plainToInstance reads.
export const received = plainToInstance(User, plain, { direction: 'output' });
export const receivedIsUser: Equal<typeof received, User> = true;
// @ts-expect-error: they are those that a client writes, or those that instanceToPlain wrote.
plainToInstance(User, plain, { direction: 'both' });

// A class whose constructor is protected or private is a class as any other, with the type of its instances.
abstract class Guarded {
  name: string;

  protected constructor(name: string) {
    this.name = name;
  }
}

class Money {
  readonly cents: number;

  private constructor(cents: number) {
    this.cents = cents;
  }

  static of(cents: number): Money {
    return new Money(cents);
  }
}

class Envelope<T> {
  items: T[] = [];
}

export const guarded = plainToInstance(Guarded, plain);
export const money = plainToInstance(Money, plain);
export const moneys = plainToInstance(Money, readonlyPlains);
export const maybeMoney = transformer.plainToInstance(Money, maybePlain);
export const laterMoney = plainToInstanceAsync(Money, plain);
export const laterMoneys = transformer.plainToInstanceAsync(Money, plains);
export const guardedIsGuarded: Equal<typeof guarded, Guarded> = true;
export const moneyIsMoney: Equal<typeof money, Money> = true;
export const moneysAreMoneys: Equal<typeof moneys, Money[]> = true;
export const maybeMoneyMayBeNull: Equal<typeof maybeMoney, Money | null> = true;
export const laterMoneyIsMoney: Equal<typeof laterMoney, Promise<Money>> = true;
export const laterMoneysAreMoneys: Equal<typeof laterMoneys, Promise<Money[]>> = true;
export const listed: readonly AnyClass[] = [User, Person, Guarded, Money, Date];
export const guardedType: unknown = Type(() => Guarded);
export const moneyType: unknown = Type(() => Money);
export const guardedDiscriminator: unknown = Discriminator({ property: 'kind', subTypes: [] })(Guarded);

// The type arguments of a generic class are unknown, as before.
export const envelope = plainToInstance(Envelope, plain);
export const envelopeIsOfUnknown: Equal<typeof envelope, Envelope<unknown>> = true;

// @ts-expect-error: a function that returns a class is no class.
export const wrapped: unknown = plainToInstance(() => Money, plain);
// @ts-expect-error: a function is no class either.
export const listedFunction: readonly AnyClass[] = [() => Money];
// @ts-expect-error: @Type takes a function that returns the class, which a class whose constructor is private is not.
export const unwrappedType: unknown = Type(Money);
// @ts-expect-error: a class whose constructor is private is made from objects too.
export const moneyFromText: unknown = plainToInstance(Money, json);
