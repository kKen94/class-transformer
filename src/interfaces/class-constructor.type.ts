/**
 * A class that can be instantiated with `new`, whatever the parameters of its constructor.
 */
export type ClassConstructor<T> = new (...args: never[]) => T;

/**
 * Any class, abstract classes and built-in constructors such as `Date` included.
 */
export type AnyClass = abstract new (...args: never[]) => unknown;
