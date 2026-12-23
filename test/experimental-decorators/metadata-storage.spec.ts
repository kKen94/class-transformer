import 'reflect-metadata';
import { defaultMetadataStorage } from '../../src/metadata/default-metadata-storage';
import { Exclude, Expose, plainToInstance, Transform, Type } from '../../src/index';

describe('metadata storage with experimentalDecorators', () => {
  it('forgets the metadata of every decorator on clear()', () => {
    defaultMetadataStorage.clear();

    class Photo {
      url: string;
    }

    class User {
      @Transform(({ value }) => (value as number) * 2)
      score: number;

      @Expose({ name: 'full_name' })
      name: string;

      @Exclude()
      password: string;

      @Type(() => Photo)
      photo: Photo;
    }

    const plainUser = { score: 1, full_name: 'Umed', password: 'secret', photo: { url: 'me.jpg' } };
    const user = plainToInstance(User, plainUser);
    expect(user.score).toBe(2);
    expect(user.name).toBe('Umed');
    expect(user.password).toBeUndefined();
    expect(user.photo).toBeInstanceOf(Photo);

    defaultMetadataStorage.clear();
    expect(plainToInstance(User, plainUser)).toEqual(plainUser);
    expect(plainToInstance(User, plainUser).photo).not.toBeInstanceOf(Photo);
  });

  it('gives as the declared type the class that TypeScript records for a @Type without a function', () => {
    class Photo {}
    class Album {
      @Type()
      cover: Photo;

      // TypeScript records Array here, which is not what the decorator says.
      @Type(() => Photo)
      photos: Photo[];
    }

    for (const property of ['cover', 'photos']) {
      expect(defaultMetadataStorage.findDeclaredType(Album, property)).toStrictEqual({
        type: Photo,
        collection: undefined,
      });
    }
  });
});
