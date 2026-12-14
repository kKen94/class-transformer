import 'reflect-metadata';
import { ClassTransformer, Expose, Type } from '../../src/index';

describe('ClassTransformer', () => {
  class Photo {
    url: string;
  }

  class User {
    @Expose({ name: 'full_name' })
    name: string;

    @Type(() => Photo)
    photo: Photo;
  }

  const transformer = new ClassTransformer();
  const plainUser = { full_name: 'Umed Khudoiberdiev', photo: { url: 'me.jpg' } };

  it('converts plain objects to instances', () => {
    const user = transformer.plainToInstance(User, plainUser);
    expect(user).toBeInstanceOf(User);
    expect(user.name).toBe('Umed Khudoiberdiev');
    expect(user.photo).toBeInstanceOf(Photo);

    const users = transformer.plainToInstance(User, [plainUser]);
    expect(users).toHaveLength(1);
    expect(users[0]).toBeInstanceOf(User);
  });

  it('converts instances to plain objects', () => {
    const user = transformer.plainToInstance(User, plainUser);
    expect(transformer.instanceToPlain(user)).toEqual(plainUser);
    expect(transformer.instanceToPlain([user])).toEqual([plainUser]);
  });

  it('converts instances to new instances', () => {
    class Album {
      title: string;

      @Type(() => Photo)
      cover: Photo;
    }

    const album = transformer.plainToInstance(Album, { title: 'Summer', cover: { url: 'sea.jpg' } });
    const copy = transformer.instanceToInstance(album);
    expect(copy).not.toBe(album);
    expect(copy).toBeInstanceOf(Album);
    expect(copy).toEqual(album);
    expect(copy.cover).not.toBe(album.cover);
    expect(transformer.instanceToInstance([album])).toEqual([album]);
  });
});
