import { Exclude, Expose, snakeCaseNaming } from '../../src/index';
import type { ClassConstructor, ClassTransformOptions, NamingPolicy } from '../../src/index';

// The classes and the options with which the specs check that defaultMetadataStorage.findPlainPlace() and the
// transformations agree on where each property is. Every property has an initializer, so that new instances have it.

/** What a property holds before a transformation fills it. */
export const UNSET = 'unset';

class Undecorated {
  id = UNSET;
  firstName = UNSET;
  _internal = UNSET;
}

class Named {
  @Expose()
  id = UNSET;

  @Expose({ name: 'mail' })
  emailAddress = UNSET;

  // Its name in the class starts with the prefix of the options below, its name in plain objects does not.
  @Expose({ name: 'visits' })
  _visits = UNSET;

  // The other way round.
  @Expose({ name: '_score' })
  score = UNSET;

  homeTown = UNSET;
}

class AtPaths {
  @Expose({ path: ['address', 'city'] })
  city = UNSET;

  @Expose({ path: ['address', 'geo.point', 'zip'] })
  zipCode = UNSET;

  @Expose({ path: ['_meta', 'owner'], groups: ['admin'] })
  owner = UNSET;

  id = UNSET;
}

class ByDirection {
  @Expose({ name: 'user_name', toClassOnly: true })
  @Expose({ name: 'userName', toPlainOnly: true })
  name = UNSET;

  @Expose({ path: ['contact', 'phone'], toPlainOnly: true })
  @Expose({ name: 'tel', toClassOnly: true })
  phoneNumber = UNSET;

  @Expose({ name: 'written', toPlainOnly: true })
  writtenName = UNSET;

  @Expose({ name: 'read', toClassOnly: true })
  readName = UNSET;

  @Expose({ groups: ['admin'], toPlainOnly: true })
  adminOutput = UNSET;

  @Expose({ groups: ['admin'], toClassOnly: true })
  adminInput = UNSET;
}

class InScopes {
  @Expose({ name: 'full', groups: ['admin'] })
  @Expose({ name: 'short' })
  name = UNSET;

  @Expose({ groups: ['admin', 'owner'] })
  salary = UNSET;

  @Expose({ name: 'new', since: 2 })
  @Expose({ name: 'old', until: 2 })
  label = UNSET;

  @Expose({ since: 2 })
  lastSeen = UNSET;

  @Exclude({ groups: ['admin'] })
  hiddenFromAdmins = UNSET;

  @Exclude({ since: 2 })
  retired = UNSET;
}

class Excluded {
  id = UNSET;

  @Exclude()
  password = UNSET;

  @Exclude({ toPlainOnly: true })
  onlyRead = UNSET;

  @Exclude({ toClassOnly: true })
  onlyWritten = UNSET;

  @Expose({ name: 'pin_code' })
  @Exclude({ toPlainOnly: true })
  pinCode = UNSET;
}

/** Conditions that leave nothing out: the properties have the places that their other decorators give them. */
class WithConditions {
  id = UNSET;

  @Exclude({ if: () => false })
  phone = UNSET;

  @Expose({ name: 'mail' })
  @Exclude({ if: () => false, toPlainOnly: true })
  emailAddress = UNSET;

  @Expose({ path: ['address', 'city'], groups: ['admin'] })
  @Exclude({ if: () => false, since: 2 })
  city = UNSET;

  @Exclude({ if: () => false })
  @Exclude({ groups: ['guest'] })
  notes = UNSET;
}

@Exclude()
class ExcludedClass {
  @Expose()
  id = UNSET;

  @Expose({ name: 'nick' })
  nickName = UNSET;

  @Expose({ groups: ['admin'] })
  salary = UNSET;

  password = UNSET;
}

@Expose()
class ExposedClass {
  id = UNSET;

  firstName = UNSET;

  @Exclude()
  password = UNSET;
}

@Exclude({ toPlainOnly: true })
class ExcludedFromOutput {
  @Expose()
  id = UNSET;

  firstName = UNSET;
}

@Exclude({ groups: ['admin'] })
class ExcludedForAdmins {
  @Expose()
  id = UNSET;

  firstName = UNSET;
}

class Child extends ByDirection {
  // It replaces the @Expose of the parent for the output, and keeps the one for the input.
  @Expose({ name: 'child_name', toPlainOnly: true })
  override name = UNSET;

  @Exclude({ toPlainOnly: true })
  override readName = UNSET;

  ownField = UNSET;
}

class ExcludedChild extends ExcludedClass {
  @Expose()
  ownField = UNSET;

  otherField = UNSET;
}

/** Two properties with one name: in plain objects the last one wins, and both read it. */
class SharedName {
  @Expose({ name: 'total' })
  amount1 = UNSET;

  @Expose({ name: 'total' })
  amount2 = UNSET;
}

/** A property without `@Expose` that has the name that another one takes in plain objects. */
class TakenName {
  @Expose({ name: 'label2' })
  label1 = UNSET;

  label2 = UNSET;
}

const classes: ClassConstructor<object>[] = [
  Undecorated,
  Named,
  AtPaths,
  ByDirection,
  InScopes,
  Excluded,
  WithConditions,
  ExcludedClass,
  ExposedClass,
  ExcludedFromOutput,
  ExcludedForAdmins,
  Child,
  ExcludedChild,
  SharedName,
];

/** A policy without `toClass`, which keeps the keys that no known property has. */
const oneWayNaming: NamingPolicy = { toPlain: name => snakeCaseNaming.toPlain(name) };

const optionsOfCases: ClassTransformOptions[] = [
  {},
  { groups: ['admin'] },
  { groups: ['guest'] },
  { version: 1 },
  { version: 2 },
  { version: 2, groups: ['guest', 'admin'] },
  { strategy: 'excludeAll' },
  { strategy: 'exposeAll' },
  { excludeExtraneousValues: true },
  { excludeExtraneousValues: true, strategy: 'exposeAll' },
  { excludePrefixes: ['_'] },
  { ignoreDecorators: true },
  { ignoreDecorators: true, excludeExtraneousValues: true },
  { namingPolicy: snakeCaseNaming },
  { namingPolicy: snakeCaseNaming, groups: ['admin'], version: 1 },
  { namingPolicy: snakeCaseNaming, excludeExtraneousValues: true },
  { namingPolicy: snakeCaseNaming, ignoreDecorators: true },
  { namingPolicy: snakeCaseNaming, ignoreDecorators: true, excludeExtraneousValues: true },
  { namingPolicy: oneWayNaming },
  { namingPolicy: oneWayNaming, ignoreDecorators: true },
];

/** A class and the options of its transformations, with a title that names both. */
export type PlainPlaceCase = readonly [title: string, cls: ClassConstructor<object>, options: ClassTransformOptions];

/**
 * Every class with every option. A naming policy refuses the two properties of `TakenName`, which the tests of the
 * policies check.
 */
export const plainPlaceCases: PlainPlaceCase[] = [
  ...classes.flatMap(cls => optionsOfCases.map(options => [cls, options] as const)),
  ...optionsOfCases.filter(options => options.namingPolicy === undefined).map(options => [TakenName, options] as const),
].map(([cls, options]) => {
  const { namingPolicy, ...others } = options;
  const policy = namingPolicy === undefined ? [] : [namingPolicy === oneWayNaming ? 'oneWayNaming' : 'snakeCaseNaming'];
  const shown = [...policy, ...Object.entries(others).map(([name, value]) => `${name} ${JSON.stringify(value)}`)];
  return [`${cls.name} with ${shown.join(', ') || 'no options'}`, cls, options];
});

/** What the properties of the instances of the cases hold: the two properties that share a name hold one value. */
export function valueOf(property: string): string {
  return `value of ${property.replace(/\d$/, '')}`;
}

/** An instance of a class of the cases whose properties all hold their value. */
export function filledInstance(cls: ClassConstructor<object>): Record<string, unknown> {
  const instance = new cls() as Record<string, unknown>;
  for (const property of Object.keys(instance)) instance[property] = valueOf(property);
  return instance;
}
