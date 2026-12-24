import {
  instanceToInstance,
  instanceToPlain,
  instanceToPlainAsync,
  MaxDepthExceededError,
  plainToInstance,
  plainToInstanceAsync,
  TransformationError,
  Type,
} from '../../src/index';

/** An object nested `levels` levels deep: each level but the last holds the next under `child`. */
function nested(levels: number): Record<string, unknown> {
  const root: Record<string, unknown> = {};
  let current = root;
  for (let level = 1; level < levels; level++) {
    const child: Record<string, unknown> = {};
    current.child = child;
    current = child;
  }
  return root;
}

class Tree {
  @Type(() => Tree)
  child?: Tree;
}

const transforms = [
  ['plainToInstance', (value: object, maxDepth?: number) => plainToInstance(Tree, value, { maxDepth })],
  ['instanceToPlain', (value: object, maxDepth?: number) => instanceToPlain(value, { maxDepth })],
  ['instanceToInstance', (value: object, maxDepth?: number) => instanceToInstance(value, { maxDepth })],
] as const;

describe('the maxDepth option', () => {
  it.each(transforms)('%s takes 64 levels by default, and throws past them', (_name, transform) => {
    expect(() => transform(nested(64))).not.toThrow();
    expect(() => transform(nested(65))).toThrow(MaxDepthExceededError);
  });

  it.each(transforms)('%s takes the levels the option gives', (_name, transform) => {
    expect(() => transform(nested(3), 3)).not.toThrow();
    expect(() => transform(nested(4), 3)).toThrow(MaxDepthExceededError);
    expect(() => transform(nested(200), Infinity)).not.toThrow();
  });

  it.each(transforms)('%s ends at the call stack with Infinity, with an error of the engine', (_name, transform) => {
    let caught: unknown;
    try {
      transform(nested(100_000), Infinity);
    } catch (error) {
      caught = error;
    }

    // Jest runs the tests in a realm of its own, where the RangeError of the engine may be another class.
    expect(caught).not.toBeInstanceOf(MaxDepthExceededError);
    expect(caught).toMatchObject({ name: 'RangeError', message: 'Maximum call stack size exceeded' });
  });

  it.each(transforms)('%s counts the depth of each value, never the number of values', (_name, transform) => {
    // Six levels: the root, its child, the array, and a thousand elements three levels deep each.
    const wide = { child: { list: Array.from({ length: 1000 }, () => nested(3)) } };
    const maps = Array.from({ length: 1000 }, () => new Map([['key', nested(1)]]));

    expect(() => transform(wide)).not.toThrow();
    expect(() => transform(wide, 6)).not.toThrow();
    expect(() => transform(wide, 5)).toThrow(MaxDepthExceededError);
    expect(() => transform({ maps }, 4)).not.toThrow();
  });

  it('counts the depth of each value, never the number of values, waiting for promises', async () => {
    const wide = () => ({ list: Array.from({ length: 1000 }, () => nested(3)) });

    await expect(instanceToPlainAsync(Promise.resolve(wide()), { maxDepth: 5 })).resolves.toEqual(wide());
    await expect(plainToInstanceAsync(Tree, { child: Promise.resolve(wide()) })).resolves.toBeInstanceOf(Tree);
    await expect(instanceToPlainAsync(Promise.resolve(wide()), { maxDepth: 4 })).rejects.toThrow(MaxDepthExceededError);
  });

  it('counts arrays, Sets and Maps as levels, and only them and objects', () => {
    const value = { list: [new Set([new Map([['key', { leaf: 'text' }]])])] };

    expect(() => instanceToPlain(value, { maxDepth: 5 })).not.toThrow();
    expect(() => instanceToPlain(value, { maxDepth: 4 })).toThrow(MaxDepthExceededError);
    expect(() => instanceToPlain([[[1]]], { maxDepth: 3 })).not.toThrow();
    expect(() => instanceToPlain([[[[1]]]], { maxDepth: 3 })).toThrow(MaxDepthExceededError);
  });

  it('stops a deeply nested JSON body before it overflows the stack', () => {
    const levels = 20000;
    const body: unknown = JSON.parse(`${'{"child":'.repeat(levels)}null${'}'.repeat(levels)}`);

    expect(() => plainToInstance(Tree, body as object)).toThrow(MaxDepthExceededError);
  });

  it('throws an error that tells the limit and nothing of the value', () => {
    let error: unknown;
    try {
      instanceToPlain(nested(3), { maxDepth: 2 });
    } catch (thrown) {
      error = thrown;
    }

    expect(error).toBeInstanceOf(MaxDepthExceededError);
    expect(error).toBeInstanceOf(TransformationError);
    expect(error).toMatchObject({
      name: 'MaxDepthExceededError',
      maxDepth: 2,
      message: 'The value is nested more than 2 levels deep, the limit of the maxDepth option.',
    });
  });

  it.each([
    ['a number', 7],
    ['a text', '7'],
  ])('names the place in a Map by its key, %s, in a plain object too', (_name, key) => {
    let error: unknown;
    try {
      instanceToPlain({ byId: new Map([[key, nested(1)]]) }, { maxDepth: 2 });
    } catch (thrown) {
      error = thrown;
    }

    expect(error).toBeInstanceOf(MaxDepthExceededError);
    expect((error as MaxDepthExceededError).path).toStrictEqual(['byId', key]);
  });

  it('has an error that an application can make, which says nothing of a place without its path', () => {
    expect(new MaxDepthExceededError(3).path).toEqual([]);
  });

  it('counts the levels of the value of a promise from where the promise is', async () => {
    const plain = instanceToPlain(
      { fine: Promise.resolve(nested(2)), deep: Promise.resolve(nested(3)) },
      { maxDepth: 3 },
    );

    await expect(plain.fine).resolves.toEqual(nested(2));
    await expect(plain.deep).rejects.toThrow(MaxDepthExceededError);
  });

  it.each([0, -1, 1.5, NaN, '64'])('rejects %p', maxDepth => {
    expect(() => instanceToPlain({}, { maxDepth: maxDepth as number })).toThrow(
      new RangeError(`The maxDepth option must be a positive integer or Infinity, not ${String(maxDepth)}.`),
    );
  });
});
