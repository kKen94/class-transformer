import {
  Exclude,
  Expose,
  instanceToInstance,
  instanceToPlain,
  plainToInstance,
  Transform,
  Type,
} from '../../src/index';

describe('the decorators of a property whose name is a number', () => {
  // The keys of objects are strings: the decorators must know such a property by the string, not by the number.
  class Row {
    @Expose({ name: 'first' })
    0: unknown;

    @Exclude()
    1: unknown = 'unset';

    @Type(() => Date)
    2: unknown;

    @Transform(({ value }) => String(value).toUpperCase())
    3: unknown;
  }
  const date = new Date(Date.UTC(2026, 11, 16, 10));

  it('apply in every transformation', () => {
    const row = plainToInstance(Row, { first: 'a', 1: 'secret', 2: '2026-12-16T10:00:00Z', 3: 'd' });

    expect(row).toEqual({ 0: 'a', 1: 'unset', 2: date, 3: 'D' });
    expect(row).not.toHaveProperty('first');
    expect(instanceToPlain(row)).toEqual({ first: 'a', 2: date, 3: 'D' });
    expect(instanceToInstance(Object.assign(new Row(), { 0: 'a', 1: 'secret', 3: 'd' }))).toEqual({
      0: 'a',
      1: 'unset',
      3: 'D',
    });
  });
});
