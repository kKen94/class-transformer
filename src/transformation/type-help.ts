import type { DeclaredType, TypeHelpOptions, TypeMetadata } from '../interfaces/index.js';
import { type AnyObject, isPromise } from '../utils/index.js';
import { forEachElement, isCollection } from './built-in-values.js';

/**
 * The element of a collection to show to a type function: the first one that is neither null nor undefined, and in
 * nested collections the first innermost one. A promise shows nothing before it resolves. Undefined when there is none.
 *
 * @param collection - An array, a `Set`, a `Map`, or a plain object whose values are the elements.
 * @param levels - How many levels of nested collections to look into.
 * @param seen - The collections already looked into, which may hold one another.
 */
function findElement(collection: object, levels: number, seen: Set<object>): unknown {
  if (levels === 0 || seen.has(collection)) return undefined;
  seen.add(collection);
  let found: unknown;
  const isFound = (element: unknown): boolean => {
    if (isPromise(element)) return false;
    found = (isCollection(element) ? findElement(element, levels - 1, seen) : element) ?? undefined;
    return found !== undefined;
  };
  if (Array.isArray(collection) || collection instanceof Set) forEachElement(collection, isFound);
  else [...(collection instanceof Map ? collection.values() : Object.values(collection))].some(isFound);
  return found;
}

/**
 * What a type function receives. Its `value` is an accessor of the class, which records that the function read it: a
 * function that does not names one class for every element of a collection.
 */
export class TypeHelp implements TypeHelpOptions {
  newObject: unknown;
  object: AnyObject;
  property: string;
  context: unknown;
  /** The value to show, or until it is read, the collection that holds it. */
  #value: unknown;
  readonly #levels: number;
  #isValueRead = false;

  /**
   * @param value - The value of the property.
   * @param levels - How many levels of collections to look into for the element to show; 0 to show the value itself.
   * @param newObject - The object being built.
   * @param object - The object that holds the property.
   * @param property - The name of the property in the class.
   * @param context - The `context` option.
   */
  constructor(
    value: unknown,
    levels: number,
    newObject: unknown,
    object: AnyObject,
    property: string,
    context: unknown,
  ) {
    this.newObject = newObject;
    this.object = object;
    this.property = property;
    this.context = context;
    this.#value = value;
    this.#levels = levels;
  }

  get value(): unknown {
    if (!this.#isValueRead) {
      this.#isValueRead = true;
      if (this.#levels > 0) this.#value = findElement(this.#value as object, this.#levels, new Set());
    }
    return this.#value;
  }

  /** Tells whether a type function read the value that it was given. */
  static isValueRead(help: TypeHelp): boolean {
    return help.#isValueRead;
  }
}

/**
 * The class that the type function of a property names whatever it receives. Undefined when it reads the value, the
 * object that holds it, the object being built or the context, when it throws, and when it gives no class: what it
 * gives then says nothing of another value.
 */
export function getDeclaredClass({ typeFunction, propertyName }: TypeMetadata): DeclaredType['type'] {
  const help = new TypeHelp(undefined, 0, undefined, {}, propertyName, undefined);
  let reads = 0;
  const get = (): undefined => {
    reads++;
    return undefined;
  };
  Object.defineProperties(help, { newObject: { get }, object: { get }, context: { get } });
  let type: unknown;
  try {
    type = typeFunction(help);
  } catch {
    // It needs what it was not given.
  }
  const isDeclared = reads === 0 && !TypeHelp.isValueRead(help) && typeof type === 'function';
  return isDeclared ? (type as DeclaredType['type']) : undefined;
}
