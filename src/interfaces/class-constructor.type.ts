/**
 * A class that can be instantiated with `new`.
 */
export type ClassConstructor<T> = new (...args: any[]) => T;

/**
 * Any class, abstract classes and built-in constructors such as `Date` included.
 */
export type AnyClass = abstract new (...args: any[]) => unknown;
