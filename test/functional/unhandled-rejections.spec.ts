import { Expose, instanceToPlain, Transform, Type } from '../../src/index';

// The caller handles the rejections of its own promises: those made from them must bring none that nobody can handle.
describe('a sync transformation', () => {
  const unhandled = jest.fn();

  beforeEach(() => {
    unhandled.mockClear();
    process.on('unhandledRejection', unhandled);
  });
  afterEach(() => {
    process.off('unhandledRejection', unhandled);
  });

  class Post {
    author: Promise<unknown>;

    @Transform(() => {
      throw new Error('mine');
    })
    title = '';
  }
  const makePost = (): Post => {
    const author = Promise.reject(new Error('author'));
    author.catch(() => undefined);
    return Object.assign(new Post(), { author });
  };
  const pause = (): Promise<void> => new Promise(resolve => setTimeout(resolve, 5));

  it('leaves no unhandled rejection of the promises that it has made when it throws', async () => {
    expect(() => instanceToPlain(makePost())).toThrow('mine');
    await pause();

    expect(unhandled).not.toHaveBeenCalled();
  });

  it('leaves none either when it throws after a promise has resolved', async () => {
    const { post } = instanceToPlain({ post: Promise.resolve(makePost()) });

    await expect(post).rejects.toThrow('mine');
    await pause();
    expect(unhandled).not.toHaveBeenCalled();
  });

  it('leaves the promises of a result to the caller', async () => {
    const { author } = instanceToPlain({ author: makePost().author });

    await expect(author).rejects.toThrow('author');
  });

  it('leaves them to the caller too when an async toJSON() rejects', async () => {
    class Model {
      toJSON(): Promise<unknown> {
        return Promise.reject(new Error('toJSON'));
      }
    }

    const { model } = instanceToPlain({ model: Promise.resolve(new Model()) });

    await expect(model).rejects.toThrow('toJSON');
  });

  it('leaves none of what the toJSON of a model returns, where @Type names a class', async () => {
    class Model {
      id = 1;
      secret = 'x';

      toJSON(): Promise<unknown> {
        return Promise.reject(new Error('toJSON'));
      }
    }
    class Dto {
      @Expose()
      id: number;
    }
    class Holder {
      @Type(() => Dto)
      model = new Model();
    }

    expect(instanceToPlain(new Holder())).toEqual({ model: { id: 1 } });
    await pause();

    expect(unhandled).not.toHaveBeenCalled();
  });
});
