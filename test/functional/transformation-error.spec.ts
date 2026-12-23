import {
  type ClassConstructor,
  type ClassTransformOptions,
  Discriminator,
  DiscriminatorError,
  Expose,
  instanceToInstance,
  instanceToPlain,
  MaxDepthExceededError,
  plainToInstance,
  plainToInstanceAsync,
  Transform,
  TransformationError,
  Type,
} from '../../src/index';

class Country {
  code: string;
}

class Address {
  @Type(() => Country)
  country: Country;
}

class User {
  @Expose({ name: 'home_address' })
  @Type(() => Address)
  addresses: Address[];

  @Type(() => User)
  friends: Map<string, User>;
}

type Run = (cls: ClassConstructor<object>, plain: object, options?: ClassTransformOptions) => Promise<unknown>;

// A server reads path and reason to answer as it answers to a value that fails its validation: with the place of the
// wrong value, and with what it should be.
describe.each<[string, Run]>([
  // eslint-disable-next-line @typescript-eslint/require-await -- the errors of both functions arrive as a rejection
  ['plainToInstance', async (cls, plain, options) => plainToInstance(cls, plain, options)],
  ['plainToInstanceAsync', plainToInstanceAsync],
])('the errors of %s', (_name, run) => {
  /** The `TransformationError` of a transformation, which fails without one. */
  async function errorOf(...args: Parameters<Run>): Promise<TransformationError> {
    const error: unknown = await run(...args).then(
      () => undefined,
      (thrown: unknown) => thrown,
    );
    if (error instanceof TransformationError) return error;
    throw new Error('The transformation has thrown no TransformationError.', { cause: error });
  }

  it('have the keys of the value given itself, which are none', async () => {
    const error = await errorOf(User, 'Ana' as unknown as object);

    expect(error).toMatchObject({
      name: 'TransformationError',
      message: 'The value must be an object, not a string, to become an instance of User',
      path: [],
      reason: 'must be an object, not a string, to become an instance of User',
    });
    expect(error.cause).toBeUndefined();
  });

  it('have the positions in the arrays given', async () => {
    const error = await errorOf(User, [[{}], [{}, 5]]);

    expect(error).toMatchObject({ path: [1, 1], message: `[1][1] ${error.reason}` });
  });

  it('have the path of the name of a class, and the reason that the message gives', async () => {
    class Shape {}
    class Circle extends Shape {}
    Discriminator({ property: 'kind', subTypes: [{ name: 'circle', value: Circle }] })(Shape);

    const error = await errorOf(Shape, [{ kind: 'circle' }, { kind: 'cone' }]);

    expect(error).toBeInstanceOf(DiscriminatorError);
    expect(error.path).toEqual([1, 'kind']);
    expect(error.reason).toBe('must be one of the following values: circle');
    expect(error.message).toBe(`[1].kind ${error.reason}`);
  });

  it('have the path of the first object that is too deep, which the message leaves out', async () => {
    const plain = { home_address: [{ country: { code: 'IT' } }] };

    const error = await errorOf(User, plain, { maxDepth: 3 });

    expect(error).toBeInstanceOf(MaxDepthExceededError);
    expect(error.path).toEqual(['home_address', 0, 'country']);
    expect(error.reason).toBe('is nested more than 3 levels deep, the limit of the maxDepth option.');
    expect(error.message).toBe(`The value ${error.reason}`);
  });

  describe('that a function throws for one of its values', () => {
    const wrong = new TransformationError('must be a country of the European Union');

    /** Refuses every country, with an error of its own. */
    class Trip {
      @Expose({ name: 'to_country' })
      @Transform(({ value }) => {
        if (value === 'IT') return value as string;
        throw value === 'CH' ? wrong : new TransformationError('must be a text', { path: ['parts', 1] });
      })
      country: string;
    }

    class Traveller {
      @Type(() => Trip)
      trips: Trip[];
    }

    it('get the keys that lead to the value, and the error as their cause', async () => {
      const error = await errorOf(Traveller, { trips: [{ to_country: 'IT' }, { to_country: 'CH' }] });

      expect(error).not.toBe(wrong);
      expect(Object.getPrototypeOf(error)).toBe(TransformationError.prototype);
      expect(error).toMatchObject({
        path: ['trips', 1, 'to_country'],
        reason: 'must be a country of the European Union',
        message: 'trips[1].to_country must be a country of the European Union',
      });
      expect(error.cause).toBe(wrong);
      expect(wrong.path).toEqual([]);
    });

    it('keep the keys that they have, after those', async () => {
      const error = await errorOf(Traveller, { trips: [{ to_country: 'Italy' }] });

      expect(error.path).toEqual(['trips', 0, 'to_country', 'parts', 1]);
      expect(error.message).toBe('trips[0].to_country.parts[1] must be a text');
    });

    it('are placed when a plainToInstance that it calls was given a text', async () => {
      class Order {
        @Transform(({ value }) => plainToInstance(User, value as object[]))
        customers: User[];
      }

      const error = await errorOf(Order, { customers: [{}, 'Ana'] });

      expect(error.path).toEqual(['customers', 1]);
      expect(error.message).toBe('customers[1] must be an object, not a string, to become an instance of User');
      expect(error.cause).toMatchObject({ path: [1] });
    });

    it('are placed when a plainToInstance that it calls has a limit of its own', async () => {
      class Order {
        @Transform(({ value }) => plainToInstance(User, value as object, { maxDepth: 1 }))
        customer: User;
      }

      const error = await errorOf(Order, { customer: { home_address: [] } }, { maxDepth: 10 });

      expect(error).toBeInstanceOf(MaxDepthExceededError);
      expect(error).toMatchObject({ path: ['customer', 'home_address'], maxDepth: 1 });
      expect(error.cause).toMatchObject({ path: ['home_address'], maxDepth: 1 });
    });

    it('are the cause of a TransformationError when their class is one of the application', async () => {
      class CountryError extends TransformationError {
        readonly status = 422;
      }
      class Visit {
        @Transform(() => {
          throw new CountryError('must be a country');
        })
        country: string;
      }

      const error = await errorOf(Visit, { country: 'x' });

      expect(error).not.toBeInstanceOf(CountryError);
      expect(error.message).toBe('country must be a country');
      expect(error.cause).toBeInstanceOf(CountryError);
    });
  });
});

it('a promise that resolves to a wrong value fails with the keys that lead to the promise', async () => {
  const plain = { home_address: [{}, Promise.resolve('Rome')] };

  await expect(plainToInstanceAsync(User, plain)).resolves.toEqual({ addresses: [{}, 'Rome'] });
  await expect(plainToInstanceAsync(User, [Promise.resolve('Ana')])).rejects.toMatchObject({ path: [0] });
});

it('the functions that read instances leave the errors as they are thrown: their keys are not those of a client', () => {
  const error = new TransformationError('is wrong', { path: ['a'] });
  class Broken {
    @Transform(() => {
      throw error;
    })
    name = 'x';
  }

  for (const read of [() => instanceToPlain([new Broken()]), () => instanceToInstance([new Broken()])]) {
    let thrown: unknown;
    try {
      read();
    } catch (caught) {
      thrown = caught;
    }
    expect(thrown).toBe(error);
  }
});

it('new TransformationError() writes the place as the other errors do', () => {
  const messageAt = (path: (string | number)[]): string => new TransformationError('is wrong', { path }).message;

  expect(new TransformationError('is wrong')).toMatchObject({ path: [], message: 'The value is wrong' });
  expect(messageAt([])).toBe('The value is wrong');
  expect(messageAt([0])).toBe('[0] is wrong');
  expect(messageAt(['a', 'b c', 1, 'd'])).toBe('a["b c"][1].d is wrong');
  expect(messageAt(['x'.repeat(101)])).toBe(`"${'x'.repeat(100)}..." is wrong`);
});
