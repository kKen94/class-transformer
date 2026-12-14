/** A method, getter or setter, as a standard decorator receives it. */
type AnyMethod = (this: any, ...args: any[]) => any;

/**
 * A decorator for a class and its members, such as `@Expose` and `@Exclude`. It works with `experimentalDecorators`
 * and with the standard decorators of TypeScript 5.2 and later.
 */
export interface ClassOrMemberDecorator {
  (value: abstract new (...args: any[]) => unknown, context?: ClassDecoratorContext): void;
  (value: undefined, context: ClassFieldDecoratorContext): void;
  (value: ClassAccessorDecoratorTarget<any, any>, context: ClassAccessorDecoratorContext): void;
  (
    value: AnyMethod,
    context: ClassMethodDecoratorContext | ClassGetterDecoratorContext | ClassSetterDecoratorContext
  ): void;
  (target: object, propertyKey: string | symbol, descriptor?: PropertyDescriptor): void;
}

/**
 * A decorator for fields, accessors, getters and setters, such as `@Type` and `@Transform`. It works with
 * `experimentalDecorators` and with the standard decorators of TypeScript 5.2 and later.
 */
export interface MemberDecorator {
  (value: undefined, context: ClassFieldDecoratorContext): void;
  (value: ClassAccessorDecoratorTarget<any, any>, context: ClassAccessorDecoratorContext): void;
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
