// The cases that the benchmark measures: plainToInstance and instanceToPlain on shapes that applications use, with the
// decorators applied as experimentalDecorators applies them, so that every release of class-transformer runs them.

/** @typedef {typeof import('@kken94/class-transformer')} Library */

/**
 * Defines the classes of the cases with the decorators of one build: a user with a renamed, a trimmed, an excluded
 * and a few nested properties, a subclass of it, a class that exposes only some properties, and a class without
 * decorators.
 *
 * @param {Library} library - The build whose decorators to apply.
 */
function defineClasses({ Exclude, Expose, Transform, Type }) {
  class Address {
    street = '';
    city = '';
    zip = '';
  }
  class Photo {
    id = 0;
    url = '';
    takenAt = new Date(0);
  }
  Type(() => Date)(Photo.prototype, 'takenAt');
  class User {
    id = 0;
    firstName = '';
    lastName = '';
    email = '';
    password = '';
    createdAt = new Date(0);
    address = new Address();
    /** @type {Photo[]} */
    photos = [];
    /** @type {string[]} */
    tags = [];
  }
  Transform(({ value }) => (typeof value === 'string' ? value.trim() : value), { toClassOnly: true })(
    User.prototype,
    'firstName',
  );
  Expose({ name: 'email_address' })(User.prototype, 'email');
  Exclude({ toPlainOnly: true })(User.prototype, 'password');
  Type(() => Date)(User.prototype, 'createdAt');
  Type(() => Address)(User.prototype, 'address');
  Type(() => Photo)(User.prototype, 'photos');
  class Admin extends User {
    /** @type {string[]} */
    permissions = [];
  }
  class PublicUser {
    id = 0;
    firstName = '';
    lastName = '';
    password = '';
  }
  Exclude()(PublicUser);
  for (const name of ['id', 'firstName', 'lastName']) Expose()(PublicUser.prototype, name);
  class Point {
    x = 0;
    y = 0;
  }
  return { User, Admin, PublicUser, Point };
}

/**
 * A user as a client sends it, with the given id.
 *
 * @param {number} id - The id of the user.
 */
function plainUser(id) {
  return {
    id,
    firstName: '  Umed ',
    lastName: 'Khudoiberdiev',
    email_address: 'umed@example.com',
    password: 'secret',
    createdAt: '2026-12-16T10:00:00Z',
    address: { street: 'Rudaki 1', city: 'Dushanbe', zip: '734000' },
    photos: [
      { id: 1, url: 'a.jpg', takenAt: '2026-01-01T00:00:00Z' },
      { id: 2, url: 'b.jpg', takenAt: '2026-01-02T00:00:00Z' },
    ],
    tags: ['a', 'b', 'c'],
  };
}

/**
 * The cases to measure with one build, each a function that runs one transformation.
 *
 * @param {Library} library - The build to measure.
 * @returns {Map<string, () => unknown>} The cases, by name.
 */
export function casesOf(library) {
  const { plainToInstance, instanceToPlain } = library;
  const { User, Admin, PublicUser, Point } = defineClasses(library);
  const one = plainUser(1);
  const hundred = Array.from({ length: 100 }, (_, index) => plainUser(index));
  const user = plainToInstance(User, one);
  const users = plainToInstance(User, hundred);
  const admin = plainToInstance(Admin, { ...one, permissions: ['all'] });
  const points = Array.from({ length: 100 }, (_, index) => ({ x: index, y: -index }));
  /** @type {[string, () => unknown][]} */
  const cases = [
    ['plainToInstance, a user', () => plainToInstance(User, one)],
    ['plainToInstance, 100 users', () => plainToInstance(User, hundred)],
    ['plainToInstance, a subclass', () => plainToInstance(Admin, { ...one, permissions: ['all'] })],
    ['plainToInstance, excludeExtraneousValues', () => plainToInstance(User, one, { excludeExtraneousValues: true })],
    ['plainToInstance, @Exclude() on the class', () => plainToInstance(PublicUser, one)],
    ['plainToInstance, 100 undecorated objects', () => plainToInstance(Point, points)],
    ['instanceToPlain, a user', () => instanceToPlain(user)],
    ['instanceToPlain, 100 users', () => instanceToPlain(users)],
    ['instanceToPlain, a subclass', () => instanceToPlain(admin)],
    ['instanceToPlain, groups', () => instanceToPlain(user, { groups: ['admin'] })],
  ];
  return new Map(cases);
}
