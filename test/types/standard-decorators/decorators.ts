// The decorators with the standard decorators of TypeScript 5.2 and later, which also apply to accessor fields.
import { Exclude, Expose, Transform, TransformInstanceToPlain, Type } from '../../../src/index.js';

class Photo {
  url = '';
}

@Exclude({ toPlainOnly: true, groups: ['guest'] })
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

  // A property takes several decorators of a kind, each with the groups, the versions and the direction it is for.
  @Expose({ name: 'secret_code', groups: ['admin'] })
  @Expose({ name: 'code', since: 1, until: 2 })
  @Exclude({ groups: ['guest'], since: 2, toPlainOnly: true })
  @Exclude({ until: 1, toClassOnly: true })
  password = '';

  // @ts-expect-error: @Exclude takes no name.
  @Exclude({ name: 'internal' })
  internal = '';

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
