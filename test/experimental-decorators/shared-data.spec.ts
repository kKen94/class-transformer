import 'reflect-metadata';
import { defaultMetadataStorage, Exclude, Expose, Transform, Type } from '../../src/index';
import type { ClassTransformerSharedData, TransformFnParams } from '../../src/index';

const KEY = Symbol.for('@kken94/class-transformer.metadata-storage.v1');

function sharedData(): ClassTransformerSharedData {
  return Reflect.get(globalThis, KEY) as ClassTransformerSharedData;
}

// The decorators applied with experimentalDecorators keep their metadata in the shared data, which other libraries
// read: these are the records they leave.
describe('the shared data of experimentalDecorators', () => {
  beforeEach(() => {
    defaultMetadataStorage.clear();
  });

  it('holds exactly the records of the decorators, the ones of @Transform in the order they were applied', () => {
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

    const data = sharedData();
    expect(data.types.get(User)).toEqual(
      new Map([
        ['photo', { target: User, propertyName: 'photo', reflectedType: Photo, typeFunction: photoType, options: {} }],
      ]),
    );
    expect(data.transforms.get(User)).toEqual(
      new Map([
        [
          'name',
          [
            { target: User, propertyName: 'name', transformFn: bottom, options: {} },
            { target: User, propertyName: 'name', transformFn: top, options: { toClassOnly: true } },
          ],
        ],
      ]),
    );
    expect(data.exposes.get(User)).toEqual(
      new Map([
        ['name', { target: User, propertyName: 'name', options: { name: 'full_name' } }],
        ['photo', { target: User, propertyName: 'photo', options: {} }],
      ]),
    );
    expect(data.excludes.get(User)).toEqual(
      new Map([
        ['password', { target: User, propertyName: 'password', options: { toPlainOnly: true } }],
        [undefined, { target: User, propertyName: undefined, options: {} }],
      ]),
    );
  });
});
