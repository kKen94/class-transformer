import * as api from '../../src/index';

describe('package exports', () => {
  it('exports the public API', () => {
    expect(Object.keys(api).sort()).toEqual([
      'ClassTransformer',
      'Exclude',
      'Expose',
      'Transform',
      'TransformInstanceToInstance',
      'TransformInstanceToPlain',
      'TransformPlainToInstance',
      'TransformationType',
      'Type',
      'defaultMetadataStorage',
      'instanceToInstance',
      'instanceToPlain',
      'plainToInstance',
    ]);
  });

  it('keeps the metadata storage on the global object, shared by every copy of this major version', () => {
    expect((globalThis as Record<symbol, unknown>)[Symbol.for('@kken94/class-transformer.metadata-storage.v1')]).toBe(
      api.defaultMetadataStorage
    );
  });
});
