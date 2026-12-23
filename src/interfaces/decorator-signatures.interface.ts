import type { AnyClass } from './class-constructor.type.js';

/** A method, getter or setter, as a standard decorator receives it, whatever its class, parameters and result. */
type AnyMethod = (this: never, ...args: never[]) => unknown;

/**
 * A decorator for classes only, such as `@Discriminator`. It works with `experimentalDecorators` and with the standard
 * decorators of TypeScript 5.2 and later.
 */
export type ClassOnlyDecorator = (value: AnyClass, context?: ClassDecoratorContext) => void;

/**
 * A decorator for a class and its members, such as `@Expose` and `@Exclude`. It works with `experimentalDecorators`
 * and with the standard decorators of TypeScript 5.2 and later.
 */
export interface ClassOrMemberDecorator {
  (value: AnyClass, context?: ClassDecoratorContext): void;
  (value: undefined, context: ClassFieldDecoratorContext): void;
  (value: ClassAccessorDecoratorTarget<unknown, unknown>, context: ClassAccessorDecoratorContext): void;
  (
    value: AnyMethod,
    context: ClassMethodDecoratorContext | ClassGetterDecoratorContext | ClassSetterDecoratorContext,
  ): void;
  (target: object, propertyKey: string | symbol, descriptor?: PropertyDescriptor): void;
}

/**
 * A decorator for fields, accessors, getters and setters, such as `@Type` and `@Transform`. It works with
 * `experimentalDecorators` and with the standard decorators of TypeScript 5.2 and later.
 */
export interface MemberDecorator {
  (value: undefined, context: ClassFieldDecoratorContext): void;
  (value: ClassAccessorDecoratorTarget<unknown, unknown>, context: ClassAccessorDecoratorContext): void;
  (value: AnyMethod, context: ClassGetterDecoratorContext | ClassSetterDecoratorContext): void;
  (target: object, propertyKey: string | symbol, descriptor?: PropertyDescriptor): void;
}

/**
 * A decorator that transforms what a method or a getter returns, such as `@TransformInstanceToPlain`. It works with
 * `experimentalDecorators` and with the standard decorators of TypeScript 5.2 and later.
 */
export interface MethodOrGetterDecorator {
  <T extends AnyMethod>(value: T, context: ClassMethodDecoratorContext | ClassGetterDecoratorContext): T;
  (target: object, propertyKey: string | symbol, descriptor: PropertyDescriptor): void;
}
