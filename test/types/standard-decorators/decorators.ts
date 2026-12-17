// The decorators with the standard decorators of TypeScript 5.2 and later, which also apply to accessor fields.
import { Exclude, Expose, Transform, TransformInstanceToPlain, Type } from '../../../src/index.js';

class Photo {
  url = '';
}

@Exclude()
export class Album {
  @Expose({ name: 'album_name' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value), { toClassOnly: true })
  accessor name = '';

  // @ts-expect-error: the value is unknown until it is checked.
  @Transform(({ value }) => value.trim())
  title = '';

  @Expose()
  @Type(() => Photo)
  cover: Photo = new Photo();

  @Exclude({ toPlainOnly: true })
  password = '';

  @Expose()
  get size(): number {
    return 1;
  }

  @TransformInstanceToPlain()
  toJSON(): Album {
    return this;
  }

  // @ts-expect-error: @Type decorates fields, accessors, getters and setters, not methods.
  @Type(() => Photo)
  load(): void {}
}
