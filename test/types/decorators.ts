// The decorators with experimentalDecorators, and the values their functions receive.
import {
  Discriminator,
  Exclude,
  Expose,
  Transform,
  TransformInstanceToPlain,
  TransformPlainToInstance,
  Type,
} from '../../src/index.js';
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

// A discriminator is for the class that the others extend, which may be abstract, or for the values of a property.
@Discriminator({
  property: 'kind',
  subTypes: () => [
    { name: 'circle', value: Circle },
    { name: 2, value: Square },
  ],
  fallback: () => Square,
  keepDiscriminatorProperty: true,
})
export abstract class Shape {
  label = '';

  // The decorator of the class takes an abstract class, whose instances are those of its subclasses.
  @TransformPlainToInstance(Shape)
  static read(json: string): unknown {
    return JSON.parse(json);
  }
}

class Circle extends Shape {
  radius = 0;
}

class Square extends Shape {
  side = 0;
}

export class Drawing {
  @Type(() => Shape, { discriminator: { property: 'kind', subTypes: [{ name: 'circle', value: Circle }] } })
  main?: Shape;

  // @ts-expect-error: the discriminator of a property is an option of @Type.
  @Discriminator({ property: 'kind', subTypes: [] })
  other?: Shape;

  // @ts-expect-error: a subtype is a class that new instantiates.
  @Type(() => Shape, { discriminator: { property: 'kind', subTypes: [{ name: 'shape', value: Shape }] } })
  wrong?: Shape;
}

export const valueIsUnknown: Equal<TransformFnParams['value'], unknown> = true;
export const objIsRecord: Equal<TransformFnParams['obj'], Record<string, unknown>> = true;
export const typedValueIsUnknown: Equal<TypeHelpOptions['value'], unknown> = true;
export const propertyIsString: Equal<TypeHelpOptions['property'], string> = true;
