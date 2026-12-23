import {
  type ClassTransformOptions,
  defaultMetadataStorage,
  Discriminator,
  Exclude,
  Expose,
  instanceToInstance,
  instanceToPlain,
  plainToInstance,
  plainToInstanceAsync,
  snakeCaseNaming,
  Transform,
  TransformationType,
  type TransformFnParams,
  Type,
} from '../../src/index';
import { filledInstance, plainPlaceCases, UNSET, valueOf } from './plain-place-cases';

const { PLAIN_TO_CLASS, CLASS_TO_PLAIN } = TransformationType;

// With direction: 'output', plainToInstance reads what instanceToPlain wrote with the same options, as the client of a
// server that shares its classes does, instead of what a client sends.
describe('the direction option', () => {
  it.each(plainPlaceCases)('reads back every property that instanceToPlain writes: %s', (_, cls, options) => {
    const instance = filledInstance(cls);
    const output = { ...options, direction: 'output' } as const;

    const result = plainToInstance(cls, instanceToPlain(instance, options), output) as Record<string, unknown>;

    expect(result).toBeInstanceOf(cls);
    expect(Object.keys(result)).toEqual(Object.keys(instance));
    for (const property of Object.keys(instance)) {
      const place = defaultMetadataStorage.findPlainPlace(cls, property, CLASS_TO_PLAIN, options);
      expect([property, result[property]]).toEqual([property, place === undefined ? UNSET : valueOf(property)]);
      expect(defaultMetadataStorage.findPlainPlace(cls, property, PLAIN_TO_CLASS, output)).toEqual(place);
    }
  });

  class Address {
    @Expose({ name: 'zip_code', toPlainOnly: true })
    @Expose({ name: 'zip', toClassOnly: true })
    zipCode: string;
  }

  class User {
    @Exclude({ toClassOnly: true })
    id: number;

    @Exclude({ toPlainOnly: true })
    password: string;

    @Type(() => Address)
    address: Address;

    @Type(() => Date)
    @Transform(() => 'written', { toPlainOnly: true })
    @Transform(({ value, type }: TransformFnParams) => [value, type], { toClassOnly: true })
    createdAt: unknown;
  }

  it('gives plainToInstance the names, the paths and the exclusions of instanceToPlain, nested classes included', () => {
    const written = { id: 1, address: { zip_code: '1' }, password: 'x' };
    const sent = { id: 1, address: { zip: '1' }, password: 'x' };

    expect(plainToInstance(User, written, { direction: 'output' })).toEqual({ id: 1, address: { zipCode: '1' } });
    expect(plainToInstance(User, sent)).toEqual({ password: 'x', address: { zipCode: '1' } });
    expect(plainToInstance(User, sent, { direction: 'input' })).toEqual(plainToInstance(User, sent));
  });

  it('keeps the @Type and @Transform functions of plainToInstance', () => {
    const { createdAt } = plainToInstance(User, { createdAt: 0 }, { direction: 'output' });

    expect(createdAt).toEqual([new Date(0), PLAIN_TO_CLASS]);
  });

  it('gives plainToInstanceAsync the same', async () => {
    const written = { id: Promise.resolve(1), address: { zip_code: '1' }, password: 'x', createdAt: 0 };

    expect(await plainToInstanceAsync(User, written, { direction: 'output' })).toEqual({
      id: 1,
      address: { zipCode: '1' },
      createdAt: [new Date(0), PLAIN_TO_CLASS],
    });
  });

  it('gives the value to every property that writes one name', () => {
    class Item {
      @Expose({ name: 'id', toPlainOnly: true })
      itemId: string;

      @Expose({ name: 'id', toPlainOnly: true })
      legacyId: string;

      // Without an @Expose that names it, it writes its own name, as the first one does.
      id: string;
    }

    expect(plainToInstance(Item, { id: '7' }, { direction: 'output' })).toEqual({
      itemId: '7',
      legacyId: '7',
      id: '7',
    });
    expect(plainToInstance(Item, { id: '7' })).toEqual({ id: '7' });
  });

  it('reads the strategies, the groups and the versions as instanceToPlain does', () => {
    @Exclude({ toPlainOnly: true })
    class Account {
      @Expose()
      id: number;

      @Expose({ groups: ['admin'], toPlainOnly: true })
      balance: number;

      @Expose({ since: 2, toPlainOnly: true })
      plan: string;

      secret: string;
    }
    const plain = { id: 1, balance: 2, plan: 'pro', secret: 'x' };
    const read = (options: ClassTransformOptions) =>
      plainToInstance(Account, plain, { ...options, direction: 'output' });

    expect(read({ version: 1 })).toEqual({ id: 1 });
    expect(read({ version: 2, groups: ['admin'] })).toEqual({ id: 1, balance: 2, plan: 'pro' });
    expect(plainToInstance(Account, plain, { version: 1 })).toEqual({ id: 1, secret: 'x' });
  });

  it('leaves properties out by the prefixes of their names in the class, as instanceToPlain does', () => {
    class Item {
      id = 0;

      _note = '';
    }
    const options: ClassTransformOptions = { namingPolicy: { toPlain: name => `_${name}` }, excludePrefixes: ['_'] };
    const plain = instanceToPlain(Object.assign(new Item(), { id: 1, _note: 'n' }), options);

    expect(plain).toEqual({ _id: 1 });
    expect(plainToInstance(Item, plain, { ...options, direction: 'output' })).toEqual({ id: 1, _note: '' });
    expect(plainToInstance(Item, plain, options)).toEqual({ id: 0, _note: '' });
  });

  it('reads back the keys that no property of the class has, with a naming policy too', () => {
    class Report {
      @Expose({ name: 'is_final', groups: ['admin'] })
      isFinal = false;

      @Exclude({ toPlainOnly: true })
      draftNote = '';
    }
    const report = Object.assign(new Report(), { is_final: 'extra', draft_note: 'extra', pageCount: 3 });
    const readBack = (options: ClassTransformOptions) =>
      plainToInstance(Report, instanceToPlain(report, options), { ...options, direction: 'output' });

    expect(readBack({})).toEqual(report);
    // toClass of the policy reads the names of the two properties back, and what they hold is not theirs.
    expect(readBack({ namingPolicy: snakeCaseNaming })).toEqual({ isFinal: false, draftNote: '', pageCount: 3 });
    // Without toClass, the policy keeps the keys that it does not know as they are.
    expect(readBack({ namingPolicy: { toPlain: name => snakeCaseNaming.toPlain(name) } })).toEqual({
      isFinal: false,
      is_final: 'extra',
      draftNote: '',
      draft_note: 'extra',
      page_count: 3,
    });
    // What a client sends under a name that the class gives to a group is dropped instead.
    expect(plainToInstance(Report, { is_final: true, pageCount: 3 })).toEqual({
      isFinal: false,
      draftNote: '',
      pageCount: 3,
    });
  });

  it('changes nothing in instanceToPlain and instanceToInstance', () => {
    const user = plainToInstance(User, { address: { zip: '1' }, password: 'x' });
    user.id = 1;
    user.createdAt = new Date(0);
    const options = { direction: 'output' } as const;

    expect(instanceToPlain(user, options)).toEqual({ id: 1, address: { zip_code: '1' }, createdAt: 'written' });
    expect(instanceToPlain(user, options)).toEqual(instanceToPlain(user));
    expect(instanceToInstance(user, options)).toEqual(instanceToInstance(user));
  });
});

it('a subclass that gives a property another name is read back only where a discriminator tells the subclass', () => {
  class Base {
    @Expose()
    id: number;
  }
  class Sub extends Base {
    @Expose({ name: 'ID' })
    override id = 1;
  }
  class Holder {
    @Type(() => Base)
    item: Base = new Sub();
  }

  const plain = instanceToPlain(new Holder());
  expect(plain).toEqual({ item: { ID: 1 } });
  expect(plainToInstance(Holder, plain, { direction: 'output' }).item.id).toBeUndefined();

  Discriminator({ property: 'kind', subTypes: [{ name: 'sub', value: Sub }] })(Base);
  const named = instanceToPlain(new Holder());
  expect(named).toEqual({ item: { ID: 1, kind: 'sub' } });
  expect(plainToInstance(Holder, named, { direction: 'output' })).toStrictEqual(new Holder());
});
