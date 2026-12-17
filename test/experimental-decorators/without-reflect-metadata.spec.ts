// This file does not load reflect-metadata: the decorators get no design types.
import { defaultMetadataStorage } from '../../src/metadata/default-metadata-storage';
import { Expose, instanceToPlain, plainToInstance, Type } from '../../src/index';

describe('experimentalDecorators without reflect-metadata', () => {
  beforeEach(() => defaultMetadataStorage.clear());

  it('transforms with type functions and the collection option', () => {
    class Photo {
      url: string;
    }

    class User {
      @Type(() => Photo)
      photo: Photo;

      @Type(() => Photo, { collection: Map })
      albums: Map<string, Photo>;

      @Type(() => String, { collection: Set })
      tags: Set<string>;
    }

    const plainUser = {
      photo: { url: 'me.jpg' },
      albums: { summer: { url: 'sea.jpg' } },
      tags: ['travel', 'sea'],
    };
    const user = plainToInstance(User, plainUser);
    expect(user.photo).toBeInstanceOf(Photo);
    expect(user.albums).toBeInstanceOf(Map);
    expect(user.albums.get('summer')).toBeInstanceOf(Photo);
    expect(user.tags).toEqual(new Set(['travel', 'sea']));
    expect(instanceToPlain(user)).toEqual(plainUser);
  });

  it('rejects @Type() without a type function', () => {
    expect(() => {
      class User {
        @Type()
        createdAt: Date;
      }
      return User;
    }).toThrow(
      '@Type() on User.createdAt needs a type function, such as @Type(() => Photo), or emitDecoratorMetadata with ' +
        'reflect-metadata loaded.',
    );
  });

  it('leaves values as they are with enableImplicitConversion', () => {
    class User {
      @Expose()
      age: number;
    }

    expect(plainToInstance(User, { age: '27' }, { enableImplicitConversion: true }).age).toBe('27');
  });
});
