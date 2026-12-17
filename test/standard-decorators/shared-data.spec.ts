import * as api from '../../src/index';
import { defaultMetadataStorage, Exclude, Expose, plainToInstance, Transform, Type } from '../../src/index';
import type { ClassTransformerSharedData, TransformFnParams } from '../../src/index';

const KEY = Symbol.for('@kken94/class-transformer.metadata-storage.v1');
const ENTRIES = Symbol.for('@kken94/class-transformer.decorator-entries.v1');

function sharedData(): ClassTransformerSharedData {
  return Reflect.get(globalThis, KEY) as ClassTransformerSharedData;
}

/** Loads another copy of the library, with modules of its own, as a second build or a second install would be. */
async function loadCopy(): Promise<typeof api> {
  let copy: typeof api | undefined;
  await jest.isolateModulesAsync(async () => {
    copy = await import('../../src/index');
  });
  if (copy === undefined) throw new Error('The copy did not load.');
  return copy;
}

// Standard decorators keep their metadata on the class, as entries of its decorator metadata, which every copy of the
// library reads for itself: none of it enters the shared data.
describe('the decorator entries of standard decorators', () => {
  const top = ({ value }: TransformFnParams): unknown => `${String(value)}>top`;
  const bottom = ({ value }: TransformFnParams): unknown => `${String(value)}>bottom`;
  const photoType = (): typeof Photo => Photo;

  class Photo {}

  @Exclude()
  class User {
    @Expose({ name: 'full_name' })
    @Transform(top, { toClassOnly: true })
    @Transform(bottom)
    accessor name = '';

    @Expose()
    @Type(photoType)
    photo: Photo;

    @Exclude({ toPlainOnly: true })
    password: string;
  }

  beforeEach(() => {
    defaultMetadataStorage.clear();
  });

  it('stay on the class, exactly as the decorators wrote them, after a transformation', () => {
    expect(plainToInstance(User, { full_name: 'Umed', photo: {} }).name).toBe('Umed>top>bottom');

    for (const map of [sharedData().types, sharedData().transforms, sharedData().exposes, sharedData().excludes]) {
      expect(map.has(User)).toBe(false);
    }
    const metadata: unknown = Reflect.get(User, Reflect.get(Symbol, 'metadata') as symbol);
    expect(Reflect.get(metadata as object, ENTRIES)).toEqual([
      { kind: 'transform', metadata: { propertyName: 'name', transformFn: bottom, options: {} } },
      { kind: 'transform', metadata: { propertyName: 'name', transformFn: top, options: { toClassOnly: true } } },
      { kind: 'expose', metadata: { propertyName: 'name', options: { name: 'full_name' } } },
      {
        kind: 'type',
        metadata: { propertyName: 'photo', reflectedType: undefined, typeFunction: photoType, options: {} },
      },
      { kind: 'expose', metadata: { propertyName: 'photo', options: {} } },
      { kind: 'exclude', metadata: { propertyName: 'password', options: { toPlainOnly: true } } },
      { kind: 'exclude', metadata: { propertyName: undefined, options: {} } },
    ]);
  });

  it('are applied once by each copy of the library', async () => {
    const copy = await loadCopy();
    const plain = { full_name: 'Umed', photo: {}, password: 'secret' };

    for (let round = 0; round < 2; round++) {
      expect(plainToInstance(User, plain).name).toBe('Umed>top>bottom');
      expect(copy.plainToInstance(User, plain).name).toBe('Umed>top>bottom');
      expect(copy.plainToInstance(User, plain).photo).toBeInstanceOf(Photo);
    }
  });
});
