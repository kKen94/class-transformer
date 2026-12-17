import 'reflect-metadata';
import { plainToInstance, Type, type ClassConstructor } from '../../src/index';

describe('generic classes made by a factory', () => {
  function pageOf<T>(itemType: ClassConstructor<T>) {
    class Page {
      total: number;

      @Type(() => itemType)
      items: T[];
    }
    return Page;
  }

  class User {
    name: string;
  }

  const UserPage = pageOf(User);

  it('transform the items to the class given to the factory', () => {
    const page = plainToInstance(UserPage, { total: 1, items: [{ name: 'Umed' }] });
    expect(page).toBeInstanceOf(UserPage);
    expect(page.total).toBe(1);
    expect(page.items[0]).toBeInstanceOf(User);
    expect(page.items[0]?.name).toBe('Umed');
  });
});
