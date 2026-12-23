import { instanceToInstance, instanceToPlain, plainToInstance, Type } from '../../src/index';

class Sheet {
  cells: unknown[];
}

const transforms = [
  ['plainToInstance', (cells: unknown[]) => plainToInstance(Sheet, { cells }).cells],
  ['instanceToPlain', (cells: unknown[]) => instanceToPlain({ cells }).cells as unknown[]],
  ['instanceToInstance', (cells: unknown[]) => instanceToInstance({ cells }).cells],
] as const;

// The transformation visits the elements that an array has, as forEach does, but never walks its holes one by one: a
// sparse array whose length is 4294967295 takes as long as its elements.
describe('sparse arrays', () => {
  it.each(transforms)('%s leaves out the holes and keeps the order of the elements', (_name, transform) => {
    // eslint-disable-next-line no-sparse-arrays -- The holes are what the test is about.
    expect(transform([1, , 3, undefined, , 6])).toEqual([1, 3, undefined, 6]);
    expect(transform(Object.assign([1, 2], { extra: 'x' }))).toEqual([1, 2]);
    // A key that is a number but no index, such as 1.5, is no element either.
    // eslint-disable-next-line no-sparse-arrays -- The holes are what the test is about.
    expect(transform(Object.assign([1, , 3], { 1.5: 'x', extra: 'y' }))).toEqual([1, 3]);
  });

  it.each(transforms)('%s takes an array of the longest length at once', (_name, transform) => {
    const cells: unknown[] = ['first'];
    cells[2 ** 32 - 2] = 'last';

    expect(transform(cells)).toEqual(['first', 'last']);
  });

  it.each(transforms)('%s reads the array as many times as it has elements, not its length', (_name, transform) => {
    let reads = 0;
    const cells: unknown[] = [];
    cells[10] = 'a';
    cells[1_000_000] = 'b';
    const counted = new Proxy(cells, {
      get: (target, key, receiver) => (reads++, Reflect.get(target, key, receiver)),
      has: (target, key) => (reads++, Reflect.has(target, key)),
      getOwnPropertyDescriptor: (target, key) => (reads++, Reflect.getOwnPropertyDescriptor(target, key)),
    });

    expect(transform(counted)).toEqual(['a', 'b']);
    expect(reads).toBeLessThan(100);
  });

  it('shows a type function the first element that is neither null nor undefined, past the holes too', () => {
    const shown: unknown[] = [];
    class Board {
      @Type(({ value }) => {
        shown.push(value);
        return Object;
      })
      cells: unknown[];
    }
    // eslint-disable-next-line no-sparse-arrays -- The holes are what the test is about.
    const cells = [, null, 'first', 'second'];

    plainToInstance(Board, { cells });

    expect(shown[0]).toBe('first');
  });
});
