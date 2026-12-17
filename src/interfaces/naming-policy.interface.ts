/**
 * How the properties of classes are named in plain objects: the `namingPolicy` option of the transformations, such as
 * `snakeCaseNaming`. It names the properties of instances of classes only: the keys of Maps, of records and of plain
 * objects without a class are data, which keep their names. A name that `@Expose` gives with its `name` or `path`
 * option wins over the policy.
 */
export interface NamingPolicy {
  /**
   * The name in plain objects of a property of a class.
   *
   * @param propertyName - The name of the property in the class.
   */
  toPlain(propertyName: string): string;

  /**
   * The property of a class that a key of a plain object names, when transforming to a class and the key names no known
   * property of the class: one with decorators of this library, or one that a new instance has. Without it, such a key
   * is kept as it is.
   *
   * @param plainName - The key in the plain object.
   */
  toClass?(plainName: string): string;
}
