import type { AnyClass, DiscriminatorDescriptor, MethodOrGetterDecorator } from '../interfaces/index.js';
import { isPromise } from './is-promise.util.js';

type AnyFunction = (this: unknown, ...args: unknown[]) => unknown;

/**
 * Tells the context of a standard decorator from the arguments of an `experimentalDecorators` decorator.
 */
export function isDecoratorContext(value: unknown): value is DecoratorContext {
  return typeof value === 'object' && value !== null && 'kind' in value;
}

function rejectMember(decorator: string, member: string, name: string | symbol): never {
  throw new TypeError(
    `@${decorator}() cannot decorate the ${member} member ${String(name)}: only public instance properties are ` +
      'transformed.',
  );
}

function rejectClass(decorator: string): never {
  throw new TypeError(`@${decorator}() cannot decorate a class: give it to its properties.`);
}

/**
 * The property a standard decorator applies to. Only public instance properties are transformed.
 */
export function getPropertyName(decorator: string, context: DecoratorContext): string {
  if (context.kind === 'class') rejectClass(decorator);
  if (context.private) rejectMember(decorator, 'private', context.name);
  if (context.static) rejectMember(decorator, 'static', context.name);
  if (typeof context.name === 'symbol') rejectMember(decorator, 'symbol-named', context.name);
  return context.name;
}

/**
 * The class and the property an `experimentalDecorators` member decorator applies to: it gets the prototype that holds
 * the member. Only public instance properties are transformed. The name of a member written as a number, such as `0`,
 * comes as that number: the keys of objects, which the transformations look up, are strings.
 */
export function getLegacyMember(
  decorator: string,
  target: unknown,
  key: unknown,
): { target: AnyClass; propertyName: string } {
  if (typeof target === 'function') {
    if (key === undefined) rejectClass(decorator);
    rejectMember(decorator, 'static', key as string | symbol);
  }
  if (typeof key === 'symbol') rejectMember(decorator, 'symbol-named', key);
  return { target: (target as object).constructor, propertyName: String(key) };
}

/**
 * Like `getLegacyMember`, for decorators that also apply to classes, which get the class itself.
 */
export function getLegacyTarget(
  decorator: string,
  target: unknown,
  key: unknown,
): { target: AnyClass; propertyName: string | undefined } {
  return key === undefined
    ? { target: target as AnyClass, propertyName: undefined }
    : getLegacyMember(decorator, target, key);
}

/**
 * Checks an option that is a function which returns a class. The types refuse the class itself in its place, but many
 * compilers do not check them, and calling a class says nothing of the option.
 *
 * @param given - What the error is about, such as `@Type() on photo`.
 * @param option - The option, if any.
 * @param write - Writes the right form of the option, with the function in it.
 */
export function checkReturnsClass(given: string, option: unknown, write: (code: string) => string): void {
  // Only a class, and a constructor of the language such as Number, has a prototype property that cannot be replaced.
  if (typeof option !== 'function' || Object.getOwnPropertyDescriptor(option, 'prototype')?.writable !== false) return;
  const example = write(`() => ${option.name || 'Photo'}`);
  throw new TypeError(`${given} takes a function that returns the class, not the class itself: ${example}.`);
}

/**
 * Checks a discriminator given to a decorator: its property, which plain objects must be able to have, and its
 * fallback.
 *
 * @param given - What the error is about, such as `@Discriminator() on Animal`.
 * @param descriptor - The discriminator.
 */
export function checkDiscriminator(given: string, { property, fallback }: DiscriminatorDescriptor): void {
  if (typeof (property as unknown) !== 'string' || property === '' || property === '__proto__') {
    throw new TypeError(`${given} needs the property that names the class: a non-empty string other than __proto__.`);
  }
  checkReturnsClass(given, fallback, code => `{ fallback: ${code} }`);
}

/**
 * A decorator that passes what a method or a getter returns through `transform`, awaiting it first if it is a
 * promise.
 */
export function decorateResult(decorator: string, transform: (result: unknown) => unknown): MethodOrGetterDecorator {
  const wrap = (original: AnyFunction): AnyFunction =>
    function (this: unknown, ...args: unknown[]): unknown {
      const result = original.apply(this, args);
      return isPromise(result) ? result.then(transform) : transform(result);
    };

  const decorate = (target: unknown, key: unknown, descriptor?: PropertyDescriptor): AnyFunction | undefined => {
    if (isDecoratorContext(key)) {
      if (key.kind === 'method' || key.kind === 'getter') return wrap(target as AnyFunction);
    } else if (typeof descriptor?.value === 'function') {
      descriptor.value = wrap(descriptor.value as AnyFunction);
      return undefined;
    } else if (typeof descriptor?.get === 'function') {
      // eslint-disable-next-line @typescript-eslint/unbound-method -- wrap() calls the getter with its object as this.
      descriptor.get = wrap(descriptor.get);
      return undefined;
    }
    throw new TypeError(`@${decorator}() can decorate methods and getters only.`);
  };
  // One implementation serves both decorator implementations; its signatures say which arguments each passes.
  return decorate as MethodOrGetterDecorator;
}
