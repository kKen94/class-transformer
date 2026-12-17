import 'reflect-metadata';
import { defaultMetadataStorage, Exclude, Expose, TransformationType, Type } from '../../src/index';

// Libraries that build on the decorators, such as the JSON Schema generator of @kken94/class-validator/json-schema, read
// their metadata through these methods, which the README lists as stable.
describe('metadata storage API', () => {
  class Photo {
    url: string;
  }

  @Exclude()
  class User {
    @Expose({ name: 'full_name' })
    name: string;

    @Exclude()
    password: string;

    @Type(() => Photo, { collection: Map })
    albums: Map<string, Photo>;
  }

  it('finds the metadata of the decorators', () => {
    const typeMetadata = defaultMetadataStorage.findTypeMetadata(User, 'albums');
    expect(typeMetadata?.typeFunction({ newObject: undefined, object: {}, property: 'albums' })).toBe(Photo);
    expect(typeMetadata?.reflectedType).toBe(Map);

    const exposed = defaultMetadataStorage.getExposedMetadatas(User).find(metadata => metadata.propertyName === 'name');
    expect(exposed?.options.name).toBe('full_name');
    expect(defaultMetadataStorage.findExposeMetadataByCustomName(User, 'full_name')).toBe(exposed);
    expect(defaultMetadataStorage.findExposeMetadataByCustomName(User, 'name')).toBeUndefined();
    expect(defaultMetadataStorage.findExposeMetadata(User, 'name')).toBe(exposed);
    expect(defaultMetadataStorage.findExposeMetadata(User, 'password')).toBeUndefined();

    expect(defaultMetadataStorage.findExcludeMetadata(User, 'password')?.propertyName).toBe('password');
    expect(defaultMetadataStorage.findExcludeMetadata(User, 'name')).toBeUndefined();
    expect(defaultMetadataStorage.getExcludedMetadatas(User).map(metadata => metadata.propertyName)).toEqual([
      'password',
    ]);
  });

  it('lists the properties that @Expose and @Exclude decorate in each direction', () => {
    class Account {
      @Expose()
      id: number;

      @Expose({ toClassOnly: true })
      @Exclude({ toPlainOnly: true })
      secret: string;

      @Exclude({ toClassOnly: true })
      createdAt: Date;
    }

    expect(defaultMetadataStorage.getExposedProperties(Account, TransformationType.PLAIN_TO_CLASS)).toEqual([
      'id',
      'secret',
    ]);
    expect(defaultMetadataStorage.getExposedProperties(Account, TransformationType.CLASS_TO_PLAIN)).toEqual(['id']);
    expect(defaultMetadataStorage.getExcludedProperties(Account, TransformationType.PLAIN_TO_CLASS)).toEqual([
      'createdAt',
    ]);
    expect(defaultMetadataStorage.getExcludedProperties(Account, TransformationType.CLASS_TO_PLAIN)).toEqual([
      'secret',
    ]);
  });

  it('tells the strategy that @Expose or @Exclude on a class, or on its nearest ancestor that has one, sets', () => {
    @Expose()
    class Exposed {}

    @Expose()
    @Exclude()
    class Both {}

    class Customer extends User {}

    @Expose()
    class Employee extends Customer {}

    class Guest extends Both {}

    expect(defaultMetadataStorage.getStrategy(User)).toBe('excludeAll');
    expect(defaultMetadataStorage.getStrategy(Exposed)).toBe('exposeAll');
    expect(defaultMetadataStorage.getStrategy(Both)).toBe('none');
    expect(defaultMetadataStorage.getStrategy(Photo)).toBe('none');
    expect(defaultMetadataStorage.getStrategy(Customer)).toBe('excludeAll');
    expect(defaultMetadataStorage.getStrategy(Employee)).toBe('exposeAll');
    expect(defaultMetadataStorage.getStrategy(Guest)).toBe('none');
  });

  it('accepts targets that are not classes', () => {
    expect(defaultMetadataStorage.findTypeMetadata('UserSchema' as unknown as typeof User, 'albums')).toBeUndefined();
  });
});
