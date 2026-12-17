import { Expose, instanceToPlain, plainToInstance, Transform } from '../../src/index';

// 0 is a version like any other: a decorator takes part from its since version, included, to its until version,
// excluded (typestack/class-transformer#1851).
describe('since and until of version 0', () => {
  class Release {
    @Expose({ until: 0 })
    legacy: string;

    @Expose({ since: 0 })
    current: string;

    @Transform(({ value }) => `before 0: ${String(value)}`, { until: 0 })
    @Transform(({ value }) => `from 0: ${String(value)}`, { since: 0 })
    note: string;
  }

  const plain = { legacy: 'old', current: 'new', note: 'text' };

  it.each([
    ['plainToInstance', (version: number) => plainToInstance(Release, plain, { version })],
    ['instanceToPlain', (version: number) => instanceToPlain(Object.assign(new Release(), plain), { version })],
  ])('%s applies them by version', (_name, transform) => {
    expect(transform(-1)).toEqual({ legacy: 'old', note: 'before 0: text' });
    expect(transform(0)).toEqual({ current: 'new', note: 'from 0: text' });
    expect(transform(1)).toEqual({ current: 'new', note: 'from 0: text' });
  });
});
