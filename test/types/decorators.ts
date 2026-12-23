// The decorators with experimentalDecorators, and the values their functions receive.
import { Exclude, Expose, Transform, TransformInstanceToPlain, Type } from '../../src/index.js';
import type { TransformFnParams, TypeHelpOptions } from '../../src/index.js';
import type { Equal } from './equal.js';

class Photo {
  url = '';
}

class Video {
  url = '';
}

@Exclude({ toPlainOnly: true, groups: ['guest'] })
export class Album {
  @Expose({ name: 'album_name' })
  // The value of a property comes from the data, of any type: it is checked before it is used as a string.
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value), { toClassOnly: true })
  name = '';

  // @ts-expect-error: the value is unknown until it is checked.
  @Transform(({ value }) => value.trim())
  title = '';

  // The type function receives the object that holds the value, whose values are unknown too.
  @Expose()
  @Type((options: TypeHelpOptions) => (options.object.kind === 'video' ? Video : Photo))
  cover: Photo | Video = new Photo();

  // A property takes several decorators of a kind, each with the groups, the versions and the direction it is for.
  @Expose({ name: 'secret_code', groups: ['admin'] })
  @Expose({ name: 'code', since: 1, until: 2 })
  @Exclude({ groups: ['guest'], since: 2, toPlainOnly: true })
  @Exclude({ until: 1, toClassOnly: true })
  password = '';

  // @ts-expect-error: @Exclude takes no name.
  @Exclude({ name: 'internal' })
  internal = '';

  @TransformInstanceToPlain()
  get summary(): Album {
    return this;
  }
}

export const valueIsUnknown: Equal<TransformFnParams['value'], unknown> = true;
export const objIsRecord: Equal<TransformFnParams['obj'], Record<string, unknown>> = true;
