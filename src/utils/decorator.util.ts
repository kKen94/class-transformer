import type { AnyClass, MethodOrGetterDecorator } from '../interfaces/index.js';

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
      'transformed.'
  );
}

/**
 * The property a standard decorator applies to. Only public instance properties are transformed.
 */
export function getPropertyName(decorator: string, context: DecoratorContext): string {
  if (context.kind === 'class') throw new TypeError(`@${decorator}() cannot decorate a class.`);
  if (context.private) rejectMember(decorator, 'private', context.name);
  if (context.static) rejectMember(decorator, 'static', context.name);
  if (typeof context.name === 'symbol') rejectMember(decorator, 'symbol-named', context.name);
  return context.name;
}

/**
 * The class and the property an `experimentalDecorators` member decorator applies to: it gets the prototype that holds
 * the member. Only public instance properties are transformed.
 */
export function getLegacyMember(
  decorator: string,
  target: unknown,
  key: unknown
): { target: AnyClass; propertyName: string } {
  if (typeof target === 'function') rejectMember(decorator, 'static', key as string | symbol);
  if (typeof key === 'symbol') rejectMember(decorator, 'symbol-named', key);
  return { target: (target as object).constructor as AnyClass, propertyName: key as string };
}

/**
 * Like `getLegacyMember`, for decorators that also apply to classes, which get the class itself.
 */
export function getLegacyTarget(
  decorator: string,
  target: unknown,
  key: unknown
): { target: AnyClass; propertyName: string | undefined } {
  return key === undefined
    ? { target: target as AnyClass, propertyName: undefined }
    : getLegacyMember(decorator, target, key);
}

function isThenable(value: unknown): value is PromiseLike<unknown> {
  return (
    (typeof value === 'object' || typeof value === 'function') &&
    value !== null &&
    typeof (value as { then?: unknown }).then === 'function'
  );
}

/**
 * A decorator that passes what a method or a getter returns through `transform`, awaiting it first if it is a
 * promise.
 */
export function decorateResult(decorator: string, transform: (result: unknown) => unknown): MethodOrGetterDecorator {
  const wrap = (original: AnyFunction): AnyFunction =>
    function (this: unknown, ...args: unknown[]): unknown {
      const result = original.apply(this, args);
      return isThenable(result) ? result.then(transform) : transform(result);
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
