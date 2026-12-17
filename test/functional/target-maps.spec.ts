import { Exclude, instanceToPlain, plainToInstance, type TargetMap } from '../../src/index';

class Address {
  city: string;
}

class Office {
  city: string;
}

class Customer {
  address: Address;
  since: Date;
  visits: number;
  name: string;
}

const plain = { address: { city: 'Rome' }, since: '2026-12-16T10:00:00Z', visits: '3', name: 'Ada' };

describe('the targetMaps option', () => {
  const targetMaps: TargetMap[] = [{ target: Customer, properties: { address: Address, since: Date, visits: Number } }];

  it('gives the properties of a class without @Type their classes', () => {
    const customer = plainToInstance(Customer, plain, { targetMaps });

    expect(customer.address).toBeInstanceOf(Address);
    expect(customer.address.city).toBe('Rome');
    expect(customer.since).toEqual(new Date('2026-12-16T10:00:00Z'));
    expect(customer.visits).toBe(3);
    expect(customer.name).toBe('Ada');
  });

  it('applies only to the class that it names', () => {
    class Supplier {
      address: Address;
    }

    const supplier = plainToInstance(Supplier, plain, { targetMaps });

    expect(supplier.address).not.toBeInstanceOf(Address);
    expect(supplier.address).toEqual({ city: 'Rome' });
  });

  it('names only the properties of its own, never the members of Object.prototype', () => {
    class Photo {
      id: number;

      @Exclude()
      secret: string;
    }
    const photo = (): Photo => Object.assign(new Photo(), { id: 1, secret: 'hidden' });
    const customer = Object.assign(new Customer(), { name: 'Ada', constructor: photo(), toString: photo() });

    expect(instanceToPlain(customer, { targetMaps })).toEqual({
      name: 'Ada',
      constructor: { id: 1 },
      toString: { id: 1 },
    });
  });

  it('takes the class of the last map that names a property', () => {
    const maps: TargetMap[] = [
      { target: Customer, properties: { address: Address } },
      { target: Customer, properties: { address: Office } },
      { target: Customer, properties: { since: Date } },
    ];

    const customer = plainToInstance(Customer, plain, { targetMaps: maps });

    expect(customer.address).toBeInstanceOf(Office);
    expect(customer.since).toBeInstanceOf(Date);
  });
});
