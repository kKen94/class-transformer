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

@Exclude()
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

  @Exclude({ toPlainOnly: true })
  password = '';

  @TransformInstanceToPlain()
  get summary(): Album {
    return this;
  }
}

export const valueIsUnknown: Equal<TransformFnParams['value'], unknown> = true;
export const objIsRecord: Equal<TransformFnParams['obj'], Record<string, unknown>> = true;
