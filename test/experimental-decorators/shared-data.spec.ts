import 'reflect-metadata';
import { defaultMetadataStorage, Exclude, Expose, Transform, Type } from '../../src/index';
import type { ClassTransformerSharedData, TransformFnParams } from '../../src/index';

const KEY = Symbol.for('@kken94/class-transformer.metadata-storage.v2');

function sharedData(): ClassTransformerSharedData {
  return Reflect.get(globalThis, KEY) as ClassTransformerSharedData;
}

// The decorators applied with experimentalDecorators keep their entries in the shared data, which other libraries read:
// these are the entries they leave.
describe('the shared data of experimentalDecorators', () => {
  beforeEach(() => {
    defaultMetadataStorage.clear();
  });

  it('holds exactly the entries of the decorators, in the order they were applied', () => {
    const top = ({ value }: TransformFnParams): unknown => value;
    const bottom = ({ value }: TransformFnParams): unknown => value;
    const photoType = (): typeof Photo => Photo;

    class Photo {}

    @Exclude()
    class User {
      @Expose({ name: 'full_name' })
      @Transform(top, { toClassOnly: true })
      @Transform(bottom)
      name: string;

      @Expose()
      @Type(photoType)
      photo: Photo;

      @Exclude({ toPlainOnly: true })
      password: string;
    }

    expect(sharedData().entries.get(User)).toEqual([
      { kind: 'transform', metadata: { propertyName: 'name', transformFn: bottom, options: {} } },
      { kind: 'transform', metadata: { propertyName: 'name', transformFn: top, options: { toClassOnly: true } } },
      { kind: 'expose', metadata: { propertyName: 'name', options: { name: 'full_name' } } },
      { kind: 'type', metadata: { propertyName: 'photo', reflectedType: Photo, typeFunction: photoType, options: {} } },
      { kind: 'expose', metadata: { propertyName: 'photo', options: {} } },
      { kind: 'exclude', metadata: { propertyName: 'password', options: { toPlainOnly: true } } },
      { kind: 'exclude', metadata: { propertyName: undefined, options: {} } },
    ]);
  });
});
