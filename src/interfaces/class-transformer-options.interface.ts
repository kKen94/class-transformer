import type { AnyClass, ClassConstructor } from './class-constructor.type.js';
import type { NamingPolicy } from './naming-policy.interface.js';
import type { TargetMap } from './target-map.interface.js';

/**
 * The options of the transformations.
 *
 * @typeParam C - The type of the `context` option.
 */
export interface ClassTransformOptions<C = unknown> {
  /**
   * Which properties of the instances of classes are transformed by default: `'exposeAll'` transforms every property of
   * the value, as when the option is left out; `'excludeAll'` transforms only the properties with `@Expose`.
   * `@Expose()` or `@Exclude()` on a class sets the strategy of that class and of its subclasses that have neither,
   * which wins over this option. Given here, `'exposeAll'` also makes `excludeExtraneousValues` keep the properties
   * that the classes declare, which the default does not. An object without a class is data: it keeps all its keys,
   * whatever this option and `excludeExtraneousValues` say.
   */
  strategy?: 'excludeAll' | 'exposeAll';

  /**
   * Keeps only the properties exposed with `@Expose`, in both directions: when converting a plain value to a class,
   * this drops the properties that the class does not declare. With `@Expose()` on the class or on the ancestor it
   * takes its strategy from, or the `'exposeAll'` strategy given in these options, it also keeps the properties that a
   * new instance of the class has: fields with initializers, fields that `useDefineForClassFields` defines, and
   * properties that the constructor sets.
   */
  excludeExtraneousValues?: boolean;

  /**
   * The groups of the transformation: an `@Expose`, `@Exclude` or `@Transform` that names groups takes part only when
   * the transformation has one of them.
   */
  groups?: string[];

  /**
   * The version of the transformation: a decorator with `since` or `until` takes part from its `since` version,
   * included, to its `until` version, excluded. 0 is a version like any other.
   */
  version?: number;

  /**
   * Which plain objects `plainToInstance()` reads: those that a client writes (`'input'`, the default), or those that
   * `instanceToPlain()` wrote with the same options (`'output'`). With `'output'`, the names, the paths, the exclusions
   * and the strategy are those of `instanceToPlain()`, while the types and the `@Transform` functions stay those of
   * `plainToInstance()`. The other transformations ignore it.
   */
  direction?: 'input' | 'output';

  /**
   * What the functions of the decorators need from outside the value, such as the user of a request: the functions of
   * `@Transform` and `@Type` and the conditions of `@Exclude` receive it as it is, at any depth. The transformations
   * never read, copy or change it.
   */
  context?: C;

  /**
   * Leaves out the properties whose name starts with one of these prefixes: with `['_']`, the properties named like
   * `_password` are skipped. Transforming to a class, the prefixes apply to the keys of the plain object.
   */
  excludePrefixes?: string[];

  /**
   * Ignores `@Expose` and `@Exclude`, on the properties and on the classes, to copy every property of the value
   * whatever they say. `excludeExtraneousValues` still keeps only the properties that they decorate.
   */
  ignoreDecorators?: boolean;

  /**
   * The classes whose instances every transformation leaves as they are, such as the `ObjectId` of a database driver
   * that takes the plain object. It comes before anything else that the transformation does with a value, promises,
   * dates and collections included, but for the `@Transform` functions of the property that holds it, which still run.
   */
  keepInstancesOf?: readonly AnyClass[];

  /**
   * Gives the classes of the properties of a class without `@Type`, for classes that you cannot decorate. When more
   * than one map names a property of a class, the last of them gives its class.
   */
  targetMaps?: TargetMap[];

  /**
   * Looks for circular references: a property or an element that refers to an object being transformed is left out,
   * and `instanceToInstance` keeps it as it is. Without it, a circular reference throws a `MaxDepthExceededError`.
   *
   * DEFAULT: `false`
   */
  enableCircularCheck?: boolean;

  /**
   * Converts the values of the properties without `@Type` to their declared types, as `@Type` converts them.
   *
   * The declared type is the one that TypeScript emits with `emitDecoratorMetadata` for decorated properties, read
   * through reflect-metadata. Standard decorators come without it: give the type with `@Type` instead.
   *
   * DEFAULT: `false`
   */
  enableImplicitConversion?: boolean;

  /**
   * When transforming to a class, keeps the initial value that a new instance gives a property which the plain object
   * lacks, or holds as `undefined`, instead of setting it to `undefined`.
   *
   * The `@Transform` functions of the property receive the initial value as they would receive a value of the plain
   * object.
   */
  exposeDefaultValues?: boolean;

  /**
   * Keeps the properties whose value is `undefined` in the result. When false, such properties are left out of the
   * result, and the instances that the transformation makes lose the class fields that hold `undefined`. The values of
   * records, which are data, stay.
   *
   * DEFAULT: `true`
   */
  exposeUnsetFields?: boolean;

  /**
   * Keeps the properties whose value is `null` in the result. When false, such properties are left out of the result,
   * so that a new instance keeps the initial value that its class gives them. The elements of arrays and Sets stay, and
   * so do the values of records, which are data.
   *
   * DEFAULT: `true`
   */
  exposeNullFields?: boolean;

  /**
   * The deepest nesting the value may have. Each object, array, `Set` and `Map` that the transformation walks is a
   * level, the value itself included, and so are an instance of a subclass of `Date` or `URL` whose own properties the
   * transformation copies, and a value whose `toJSON` it calls. A deeper value makes the transformation throw a
   * {@link MaxDepthExceededError} instead of overflowing the stack, and so does a circular reference without
   * `enableCircularCheck`. A positive integer, or `Infinity` for no limit; any other value throws a `RangeError`.
   *
   * DEFAULT: `64`
   */
  maxDepth?: number;

  /**
   * Names the properties of classes in plain objects, such as `snakeCaseNaming`, which writes `userId` as `user_id`
   * and reads it back. It names the properties of instances of classes only: the keys of Maps, of records and of plain
   * objects without a class are data, which keep their names, and a name that `@Expose` gives wins. Transforming to a
   * class, a plain key goes to the known property whose plain name it is: a property with decorators of this library,
   * or one that a new instance has. The name of such a property in the class is not read, so that each property has
   * one spelling; any other key goes to `toClass` of the policy, when it has one. `instanceToInstance` keeps the names.
   */
  namingPolicy?: NamingPolicy;

  /**
   * Builds the instances of the classes instead of `new cls()`, for classes whose constructors need arguments. It
   * receives the class and the object being transformed: the plain object, or the instance being copied. Every property
   * is then set as usual. It is called for every class the transformation makes an instance of, nested and
   * discriminated classes included, and for the subclasses of `Array`, `Set` and `Map` whose instances the
   * transformation fills, with the value that fills them as the source: the transformed elements or entries are then
   * added, and `instanceToInstance` then sets the other own properties of the collection it copies, while
   * `plainToInstance` leaves the other properties of the new collection with what this function gave them. It is never
   * called for arrays, Sets and Maps themselves, records, plain objects and the built-in classes, `Date`, `URL` and
   * their subclasses included: the constructor of such a subclass is called with a time value or a URL string instead,
   * since a conversion from a string or a number has no object to give this function. What it returns must be an
   * object, and for a subclass of `Array`, `Set` or `Map` a new, empty collection of that kind, never the one it
   * receives, or the transformation throws a `TypeError`. Without it, `new cls()` makes such a collection, emptied of
   * what the constructor added.
   *
   * `instanceToPlain` calls it only to learn the properties that the instances of a class declare, for
   * `excludeExtraneousValues`, and gives it an empty object as the source: never the instance being transformed, whose
   * extra properties would count as declared if the function copied them.
   */
  createInstance?: (cls: ClassConstructor<object>, source: object) => object;
}
