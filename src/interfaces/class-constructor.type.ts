/**
 * A class that can be instantiated with `new`, whatever the parameters of its constructor.
 */
export type ClassConstructor<T> = new (...args: never[]) => T;

/**
 * Any class, abstract classes and built-in constructors such as `Date` included, with the type of its instances.
 */
export type AnyClass<T = unknown> = abstract new (...args: never[]) => T;
