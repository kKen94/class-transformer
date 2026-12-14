import 'reflect-metadata';
import { instanceToPlain, plainToInstance, Type } from '../../src/index';

describe('subclasses of Array given with the collection option', () => {
  class Album {
    name: string;
  }

  class AlbumCollection extends Array<Album> {
    names(): string[] {
      return this.map(album => album.name);
    }
  }

  class Photo {
    @Type(() => Album, { collection: AlbumCollection })
    albums: AlbumCollection;
  }

  const plainPhoto = { albums: [{ name: 'Summer' }, { name: 'Winter' }] };

  it('fill an instance of the subclass', () => {
    const photo = plainToInstance(Photo, plainPhoto);
    expect(photo.albums).toBeInstanceOf(AlbumCollection);
    expect(photo.albums[0]).toBeInstanceOf(Album);
    expect(photo.albums.names()).toEqual(['Summer', 'Winter']);
  });

  it('become plain arrays', () => {
    const plain = instanceToPlain(plainToInstance(Photo, plainPhoto));
    expect(plain).toEqual(plainPhoto);
    expect(Array.isArray(plain.albums)).toBe(true);
    expect(plain.albums).not.toBeInstanceOf(AlbumCollection);
  });
});
