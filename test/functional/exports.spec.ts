import * as api from '../../src/index';

describe('package exports', () => {
  it('exports the public API', () => {
    expect(Object.keys(api).sort()).toEqual([
      'ClassTransformer',
      'Discriminator',
      'DiscriminatorError',
      'Exclude',
      'Expose',
      'MaxDepthExceededError',
      'Transform',
      'TransformInstanceToInstance',
      'TransformInstanceToPlain',
      'TransformPlainToInstance',
      'TransformationError',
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
