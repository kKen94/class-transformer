import 'reflect-metadata';
import { plainToInstance, Type } from '../../src/index';

describe('subclasses of Array given by the declared type', () => {
  it('fill an instance of the subclass', () => {
    class Album {
      name: string;
    }

    class AlbumCollection extends Array<Album> {}

    class Photo {
      @Type(() => Album)
      albums: AlbumCollection;
    }

    const photo = plainToInstance(Photo, { albums: [{ name: 'Summer' }] });
    expect(photo.albums).toBeInstanceOf(AlbumCollection);
    expect(photo.albums[0]).toBeInstanceOf(Album);
  });
});
