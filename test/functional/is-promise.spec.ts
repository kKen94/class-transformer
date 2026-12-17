import { TransformInstanceToPlain } from '../../src/index';
import { isPromise } from '../../src/utils/is-promise.util';

// One rule tells a promise, here and in the method decorators, as in class-validator and routing-controllers: an
// object with a then method.
describe('isPromise', () => {
  it('tells a promise and an object with a then method', () => {
    expect(isPromise(Promise.resolve(1))).toBe(true);
    expect(isPromise({ then: () => undefined })).toBe(true);
  });

  it.each([
    ['a function with a then method', Object.assign(() => undefined, { then: () => undefined })],
    ['an object whose then is not a function', { then: 'later' }],
    ['null', null],
    ['undefined', undefined],
    ['a string', 'then'],
  ])('tells %s apart', (_name, value) => {
    expect(isPromise(value)).toBe(false);
  });

  it('lets the method decorators wait for an object with a then method, and not for a function', async () => {
    const then = jest.fn();
    const callable = Object.assign(() => 'called', { then });

    class Service {
      @TransformInstanceToPlain()
      thenable() {
        return Promise.resolve({ name: 'pen' });
      }

      @TransformInstanceToPlain()
      callable() {
        return callable;
      }
    }

    const service = new Service();

    await expect(service.thenable()).resolves.toEqual({ name: 'pen' });
    expect(service.callable()).toBe(callable);
    expect(then).not.toHaveBeenCalled();
  });
});
