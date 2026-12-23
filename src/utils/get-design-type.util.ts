import type { AnyClass } from '../interfaces/index.js';

type ReflectWithMetadata = typeof Reflect & {
  getMetadata?: (metadataKey: string, target: object, propertyKey: string | symbol) => unknown;
};

/**
 * The type TypeScript emits for a decorated property with `emitDecoratorMetadata`, read through reflect-metadata.
 * Undefined without reflect-metadata, without `emitDecoratorMetadata`, and with standard decorators.
 */
export function getDesignType(target: object, propertyKey: string | symbol): AnyClass | BigIntConstructor | undefined {
  const reflect = Reflect as ReflectWithMetadata;
  if (typeof reflect.getMetadata !== 'function') return undefined;
  return reflect.getMetadata('design:type', target, propertyKey) as AnyClass | BigIntConstructor | undefined;
}
