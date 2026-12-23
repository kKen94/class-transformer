// The types for the libraries that build on the decorators: what the metadata storage answers, and the entries of the
// decorators that the copies of the library share.
import { defaultMetadataStorage, TransformationType } from '../../src/index.js';
import type {
  AnyClass,
  ClassTransformerSharedData,
  DeclaredType,
  DecoratorEntry,
  ExposeMetadata,
  PlainPlace,
  PropertyMetadata,
  ScopeOptions,
  TargetMap,
} from '../../src/index.js';
import type { Equal } from './equal.js';

abstract class Person {
  name = '';
}

// An abstract class has decorators too. A property that the transformation leaves out has no place.
export const place = defaultMetadataStorage.findPlainPlace(Person, 'name', TransformationType.PLAIN_TO_CLASS, {
  groups: ['admin'],
  direction: 'output',
});
export const placeMayBeMissing: Equal<typeof place, PlainPlace | undefined> = true;
export const pathIsReadonly: Equal<PlainPlace['path'], readonly string[]> = true;

// The class of the values of a property is any class, or BigInt, which is no constructor: a library asks for the
// discriminator of either.
export const declared = defaultMetadataStorage.findDeclaredType(Person, 'name');
export const declaredMayBeMissing: Equal<typeof declared, DeclaredType | undefined> = true;
export const typeMayBeBigInt: Equal<DeclaredType['type'], AnyClass | BigIntConstructor | undefined> = true;
export const nested = declared?.type && defaultMetadataStorage.findDiscriminator(declared.type);
export const maps: TargetMap[] = [{ target: Person, properties: { name: String, id: BigInt } }];

export const exposed = defaultMetadataStorage.getExposedMetadatas(Person);
export const exposedAreOnProperties: Equal<typeof exposed, PropertyMetadata<ExposeMetadata>[]> = true;

// A library writes the entries of the classes that it makes, each with what its decorator takes.
const scope: ScopeOptions = { groups: ['admin'], since: 1, until: 2, toPlainOnly: true };
const entries: DecoratorEntry[] = [
  { kind: 'type', metadata: { propertyName: 'name', reflectedType: undefined, typeFunction: () => Date, options: {} } },
  { kind: 'transform', metadata: { propertyName: 'name', transformFn: ({ value }) => value, options: scope } },
  { kind: 'expose', metadata: { propertyName: 'name', options: { ...scope, path: ['person', 'name'] } } },
  { kind: 'exclude', metadata: { propertyName: undefined, options: scope } },
];
declare const sharedData: ClassTransformerSharedData;
sharedData.entries.set(Person, entries);
sharedData.revision++;
// @ts-expect-error: another version of the data has another key.
sharedData.version = 1;

export const transformOfClass: DecoratorEntry = {
  kind: 'transform',
  // @ts-expect-error: a function is for a property.
  metadata: { propertyName: undefined, transformFn: ({ value }) => value, options: {} },
};
export const discriminatorOfProperty: DecoratorEntry = {
  kind: 'discriminator',
  // @ts-expect-error: a discriminator is for a class.
  metadata: { propertyName: 'name', options: { property: 'kind', subTypes: [] } },
};
