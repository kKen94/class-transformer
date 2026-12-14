import 'reflect-metadata';
import { defaultMetadataStorage, Exclude, Expose, Type } from '../../src/index';

// class-validator-jsonschema reads the metadata of the decorators through these methods.
describe('metadata storage API', () => {
  class Photo {
    url: string;
  }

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

    expect(defaultMetadataStorage.findExcludeMetadata(User, 'password')?.propertyName).toBe('password');
    expect(defaultMetadataStorage.findExcludeMetadata(User, 'name')).toBeUndefined();
    expect(defaultMetadataStorage.getExcludedMetadatas(User).map(metadata => metadata.propertyName)).toEqual([
      'password',
    ]);
  });

  it('accepts targets that are not classes', () => {
    expect(defaultMetadataStorage.findTypeMetadata('UserSchema' as unknown as typeof User, 'albums')).toBeUndefined();
  });
});
