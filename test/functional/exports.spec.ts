import * as api from '../../src/index';

describe('package exports', () => {
  it('exports the public API', () => {
    expect(Object.keys(api).sort()).toEqual([
      'ClassTransformer',
      'Exclude',
      'Expose',
      'MaxDepthExceededError',
      'Transform',
      'TransformInstanceToInstance',
      'TransformInstanceToPlain',
      'TransformPlainToInstance',
      'TransformationType',
      'Type',
      'defaultMetadataStorage',
      'instanceToInstance',
      'instanceToInstanceAsync',
      'instanceToPlain',
      'instanceToPlainAsync',
      'plainToInstance',
      'plainToInstanceAsync',
      'snakeCaseNaming',
    ]);
  });
});
