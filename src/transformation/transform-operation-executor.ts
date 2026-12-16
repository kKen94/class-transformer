import { TransformationType } from '../constants/transformation-type.constant.js';
import type {
  AnyClass,
  ClassTransformOptions,
  DiscriminatorDescriptor,
  TypeHelpOptions,
  TypeMetadata,
} from '../interfaces/index.js';
import { defaultMetadataStorage } from '../metadata/default-metadata-storage.js';
import { getDesignType, isPromise } from '../utils/index.js';

/**
 * The class to transform a value into, or the `@Type` metadata of an array whose elements have a discriminator.
 */
type Target = AnyClass | TypeMetadata | undefined;

/**
 * Buffer exists in Node.js only, and the transformer also runs in browsers.
 */
interface BufferConstructorLike {
  new (...args: never): object;
  from(value: unknown): object;
}

type AnyConstructor = abstract new (...args: never) => object;

/**
 * The stream classes of Node.js and of the web. A stream can be neither copied nor walked, so values of these classes
 * are kept as they are. `process.getBuiltinModule` reads node:stream without importing it, so browsers, which have
 * no such module, load this file unchanged.
 */
const streamClasses: AnyConstructor[] = [
  (
    globalThis as { process?: { getBuiltinModule?(id: string): { Stream?: AnyConstructor } | undefined } }
  ).process?.getBuiltinModule?.('node:stream')?.Stream,
  ...['ReadableStream', 'WritableStream', 'TransformStream'].map(
    name => (globalThis as Record<string, unknown>)[name] as AnyConstructor | undefined
  ),
].filter(type => typeof type === 'function');

/** The `slice` of every typed array, which copies; `Buffer` overrides it with one that does not. */
const sliceTypedArray = (Object.getPrototypeOf(Uint8Array.prototype) as { slice: (this: ArrayBufferView) => object })
  .slice;

/**
 * Copies binary data: an `ArrayBuffer`, a `DataView` or a typed array, which keeps its class. A `SharedArrayBuffer`
 * exists to be shared, so it is kept as it is. Anything else gives undefined.
 */
function copyBinary(value: object): object | undefined {
  if (ArrayBuffer.isView(value)) {
    return value instanceof DataView
      ? new DataView(value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength))
      : sliceTypedArray.call(value);
  }
  if (value instanceof ArrayBuffer) return value.slice(0);
  if (typeof SharedArrayBuffer === 'function' && value instanceof SharedArrayBuffer) return value;
  return undefined;
}

function instantiateArrayType(arrayType: AnyClass): unknown[] | Set<unknown> {
  const array: unknown = new (arrayType as new () => unknown)();
  if (array instanceof Set || (typeof array === 'object' && array !== null && 'push' in array)) {
    return array as unknown[] | Set<unknown>;
  }
  return [];
}

function addTo(collection: unknown[] | Set<unknown>, value: unknown): void {
  if (collection instanceof Set) collection.add(value);
  else collection.push(value);
}

function getPropertyDescriptor(object: object, key: PropertyKey): PropertyDescriptor | undefined {
  for (let current: object | null = object; current; current = Object.getPrototypeOf(current) as object | null) {
    const descriptor = Object.getOwnPropertyDescriptor(current, key);
    if (descriptor) return descriptor;
  }
  return undefined;
}

function matchesVersion(version: number, since: number | undefined, until: number | undefined): boolean {
  return (!since || version >= since) && (!until || version < until);
}

/**
 * Runs one transformation. It walks values of any shape, so it works on `any`.
 */
export class TransformOperationExecutor {
  readonly #transformationType: TransformationType;
  readonly #options: ClassTransformOptions;
  /** The objects being transformed, to detect circular references. */
  readonly #recursionStack = new Set<unknown>();

  constructor(transformationType: TransformationType, options: ClassTransformOptions) {
    this.#transformationType = transformationType;
    this.#options = options;
  }

  transform(value: any, targetType?: Target, arrayType?: AnyClass, isMap = false): any {
    if (Array.isArray(value) || value instanceof Set) {
      return this.#transformArray(value, targetType, arrayType);
    }

    if (!isMap) {
      if (targetType === String) return value == null ? value : String(value);
      if (targetType === Number) return value == null ? value : Number(value);
      if (targetType === Boolean) return value == null ? value : Boolean(value);
      if (targetType === Date || value instanceof Date) {
        if (value instanceof Date) return new Date(value.valueOf());
        return value == null ? value : new Date(value);
      }
      const NodeBuffer = (globalThis as { Buffer?: BufferConstructorLike }).Buffer;
      if (NodeBuffer && (targetType === NodeBuffer || value instanceof NodeBuffer)) {
        return value == null ? value : NodeBuffer.from(value);
      }
      if (typeof value === 'object' && value !== null) {
        const binary = copyBinary(value);
        if (binary) return binary;
        if (streamClasses.some(type => value instanceof type)) return value;
      }
      if (isPromise(value)) {
        return Promise.resolve(value).then(data => this.transform(data, targetType));
      }
    }

    if (typeof value === 'object' && value !== null) {
      return this.#transformObject(value, targetType, isMap);
    }
    return value;
  }

  #transformArray(value: unknown[] | Set<unknown>, targetType: Target, arrayType: AnyClass | undefined) {
    const newValue =
      arrayType && this.#transformationType === TransformationType.PLAIN_TO_CLASS
        ? instantiateArrayType(arrayType)
        : [];
    // forEach skips the holes of sparse arrays, and Set has a forEach with the same first argument.
    (value as unknown[]).forEach((subValue: any) => {
      if (this.#options.enableCircularCheck && this.#recursionStack.has(subValue)) {
        if (this.#transformationType === TransformationType.CLASS_TO_CLASS) addTo(newValue, subValue);
        return;
      }
      const elementType =
        typeof targetType === 'object' ? this.#getElementType(targetType, subValue, newValue) : targetType;
      addTo(newValue, this.transform(subValue, elementType, undefined, subValue instanceof Map));
    });
    return newValue;
  }

  /**
   * The class of an element of an array whose `@Type` has a discriminator.
   */
  #getElementType(metadata: TypeMetadata, element: any, newArray: unknown[] | Set<unknown>): AnyClass | undefined {
    const discriminator = metadata.options.discriminator;
    if (!discriminator?.property) return undefined;

    switch (this.#transformationType) {
      case TransformationType.PLAIN_TO_CLASS: {
        const subType = discriminator.subTypes.find(type => type.name === element?.[discriminator.property]);
        const typeHelp: TypeHelpOptions = { newObject: newArray, object: element, property: undefined };
        const defaultType = metadata.typeFunction(typeHelp);
        if (!metadata.options.keepDiscriminatorProperty && element instanceof Object) {
          Reflect.deleteProperty(element, discriminator.property);
        }
        return subType ? subType.value : defaultType;
      }
      case TransformationType.CLASS_TO_CLASS:
        return element?.constructor;
      case TransformationType.CLASS_TO_PLAIN:
        if (element instanceof Object) {
          element[discriminator.property] = this.#getDiscriminatorName(discriminator, element);
        }
        return undefined;
    }
  }

  /**
   * The class of a property value whose `@Type` has a discriminator.
   */
  #getDiscriminatedType(
    metadata: TypeMetadata,
    discriminator: DiscriminatorDescriptor,
    value: any,
    defaultType: AnyClass
  ): AnyClass | undefined {
    switch (this.#transformationType) {
      case TransformationType.PLAIN_TO_CLASS: {
        const hasDiscriminator = value instanceof Object && discriminator.property in value;
        const subType = hasDiscriminator
          ? discriminator.subTypes.find(type => type.name === value[discriminator.property])
          : undefined;
        if (!metadata.options.keepDiscriminatorProperty && hasDiscriminator) {
          Reflect.deleteProperty(value, discriminator.property);
        }
        return subType ? subType.value : defaultType;
      }
      case TransformationType.CLASS_TO_CLASS:
        return value?.constructor;
      case TransformationType.CLASS_TO_PLAIN:
        if (value) value[discriminator.property] = this.#getDiscriminatorName(discriminator, value);
        return undefined;
    }
  }

  #getDiscriminatorName(discriminator: DiscriminatorDescriptor, value: object): string | number {
    const subType = discriminator.subTypes.find(type => type.value === value.constructor);
    if (!subType) {
      throw new TypeError(
        `The discriminator "${discriminator.property}" has no subtype for the class ${value.constructor.name}.`
      );
    }
    return subType.name;
  }

  #transformObject(value: any, targetType: Target, isMap: boolean): any {
    let cls = typeof targetType === 'function' ? targetType : undefined;
    // Without a class, guess it from the value. An object that inherits from Array without being one, such as
    // { '100000000': '100000000', __proto__: [] }, could make the transformer allocate a huge array: see
    // prevent-array-bomb.spec.ts. A plain object can also have a property named constructor.
    const valueClass: unknown = value.constructor;
    if (!cls && typeof valueClass === 'function' && valueClass !== Object && valueClass !== Array) {
      cls = valueClass as AnyClass;
    }

    if (this.#options.enableCircularCheck) this.#recursionStack.add(value);

    const keys = this.#getKeys(cls, value, isMap);
    let newValue: any = {};
    if (this.#transformationType !== TransformationType.CLASS_TO_PLAIN) {
      if (isMap) newValue = new Map();
      else if (cls) newValue = new (cls as new () => unknown)();
    }

    for (const key of keys) {
      if (key === '__proto__' || key === 'constructor') continue;

      let newValueKey = key;
      let propertyName = key;
      if (!this.#options.ignoreDecorators && cls) {
        if (this.#transformationType === TransformationType.PLAIN_TO_CLASS) {
          const exposeMetadata = defaultMetadataStorage.findExposeMetadataByCustomName(cls, key);
          if (exposeMetadata) {
            propertyName = exposeMetadata.propertyName;
            newValueKey = exposeMetadata.propertyName;
          }
        } else {
          const exposedName = defaultMetadataStorage.findExposeMetadata(cls, key)?.options.name;
          if (exposedName) newValueKey = exposedName;
        }
      }

      // Read the property once: a getter runs once.
      const rawValue = value[key];
      let subValue: any;
      if (this.#transformationType === TransformationType.PLAIN_TO_CLASS) {
        // Never call the functions of the source when transforming to a class: see issue #596.
        subValue = rawValue;
      } else if (value instanceof Map) {
        subValue = value.get(key);
      } else {
        subValue = typeof rawValue === 'function' ? rawValue.call(value) : rawValue;
      }

      let type: Target = undefined;
      let isSubValueMap = subValue instanceof Map;
      if (cls && isMap) {
        type = cls;
      } else if (cls) {
        const metadata = defaultMetadataStorage.findTypeMetadata(cls, propertyName);
        if (metadata) {
          const typeHelp: TypeHelpOptions = { newObject: newValue, object: value, property: propertyName };
          const newType = metadata.typeFunction(typeHelp);
          const discriminator = metadata.options.discriminator;
          if (!discriminator?.property) {
            type = newType;
          } else if (Array.isArray(rawValue)) {
            type = metadata;
          } else {
            type = this.#getDiscriminatedType(metadata, discriminator, subValue, newType);
          }
          isSubValueMap ||= metadata.reflectedType === Map;
        } else if (this.#options.targetMaps) {
          for (const map of this.#options.targetMaps) {
            if (map.target === cls && map.properties[propertyName]) type = map.properties[propertyName];
          }
        } else if (
          this.#options.enableImplicitConversion &&
          this.#transformationType === TransformationType.PLAIN_TO_CLASS
        ) {
          type = getDesignType(cls.prototype as object, propertyName) ?? type;
        }
      }

      // The class of the array that holds the value, such as Set, when the value is an array.
      const arrayType =
        cls && Array.isArray(rawValue)
          ? defaultMetadataStorage.findTypeMetadata(cls, propertyName)?.reflectedType
          : undefined;

      // Never replace the methods of the new object, nor its accessors without a setter. A Map keeps its entries
      // apart from its properties: a key such as "size" or "get" is not a member of the Map.
      if (this.#transformationType !== TransformationType.CLASS_TO_PLAIN && !(newValue instanceof Map)) {
        const prototype = (newValue.constructor as { prototype?: object } | undefined)?.prototype;
        const descriptor = prototype ? getPropertyDescriptor(prototype, newValueKey) : undefined;
        if ((descriptor && !descriptor.set) || newValue[newValueKey] instanceof Function) continue;
      }

      let finalValue: unknown;
      if (!this.#options.enableCircularCheck || !this.#recursionStack.has(subValue)) {
        const transformKey = this.#transformationType === TransformationType.PLAIN_TO_CLASS ? newValueKey : key;
        if (this.#transformationType === TransformationType.CLASS_TO_PLAIN) {
          finalValue = this.#applyCustomTransformations(rawValue, cls, transformKey, value);
          // No custom transformation changed the value: transform the value itself, for a method what it returns.
          if (finalValue === rawValue) finalValue = subValue;
          finalValue = this.transform(finalValue, type, arrayType, isSubValueMap);
        } else if (subValue === undefined && this.#options.exposeDefaultValues) {
          // Keep the default value of the new instance.
          finalValue = newValue[newValueKey];
        } else {
          finalValue = this.transform(subValue, type, arrayType, isSubValueMap);
          finalValue = this.#applyCustomTransformations(finalValue, cls, transformKey, value);
        }
      } else if (this.#transformationType === TransformationType.CLASS_TO_CLASS) {
        finalValue = this.#applyCustomTransformations(subValue, cls, key, value);
      } else {
        continue;
      }

      if (finalValue !== undefined || this.#options.exposeUnsetFields) {
        if (newValue instanceof Map) newValue.set(newValueKey, finalValue);
        else newValue[newValueKey] = finalValue;
      }
    }

    if (this.#options.enableCircularCheck) this.#recursionStack.delete(value);

    return newValue;
  }

  #applyCustomTransformations(value: unknown, target: AnyClass | undefined, key: string, obj: unknown): unknown {
    if (!target) return value;
    const { version } = this.#options;
    let metadatas = defaultMetadataStorage.findTransformMetadatas(target, key, this.#transformationType);
    if (version !== undefined) {
      metadatas = metadatas.filter(metadata => matchesVersion(version, metadata.options.since, metadata.options.until));
    }
    metadatas = metadatas.filter(metadata => this.#matchesGroups(metadata.options.groups));
    for (const metadata of metadatas) {
      value = metadata.transformFn({ value, key, obj, type: this.#transformationType, options: this.#options });
    }
    return value;
  }

  /**
   * Tells whether something limited to these groups takes part in the transformation. With groups in the options,
   * it takes part when it has no groups or shares one; without, when it has no groups.
   */
  #matchesGroups(groups: string[] | undefined): boolean {
    const optionGroups = this.#options.groups;
    if (optionGroups?.length) return !groups || optionGroups.some(group => groups.includes(group));
    return !groups?.length;
  }

  /**
   * The keys of the value to transform, in order.
   */
  #getKeys(target: AnyClass | undefined, object: any, isMap: boolean): any[] {
    let strategy = target ? defaultMetadataStorage.getStrategy(target) : 'none';
    if (strategy === 'none') strategy = this.#options.strategy ?? 'exposeAll';

    let keys: any[] = [];
    if (strategy === 'exposeAll' || isMap) {
      keys = object instanceof Map ? [...object.keys()] : Object.keys(object);
    }
    // Expose and Exclude apply to properties, not to the keys of a map.
    if (isMap) return keys;

    if (target) {
      const storage = defaultMetadataStorage;
      const type = this.#transformationType;
      if (this.#options.ignoreDecorators) {
        // The decorators have no effect, but excludeExtraneousValues still keeps only the decorated properties.
        if (this.#options.excludeExtraneousValues) {
          keys = [...storage.getExposedProperties(target, type), ...storage.getExcludedProperties(target, type)];
        }
      } else {
        let exposedProperties = storage.getExposedProperties(target, type);
        if (type === TransformationType.PLAIN_TO_CLASS) {
          // A plain object has the exposed names.
          exposedProperties = exposedProperties.map(
            // An empty name means no name, as in 0.5.
            // eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing
            key => storage.findExposeMetadata(target, key)?.options.name || key
          );
        }
        keys = this.#options.excludeExtraneousValues ? exposedProperties : [...keys, ...exposedProperties];

        const excludedProperties = storage.getExcludedProperties(target, type);
        if (excludedProperties.length > 0) keys = keys.filter(key => !excludedProperties.includes(key));

        const { version } = this.#options;
        if (version !== undefined) {
          keys = keys.filter(key => {
            const options = storage.findExposeMetadata(target, key)?.options;
            return !options || matchesVersion(version, options.since, options.until);
          });
        }
        keys = keys.filter(key => {
          const options = storage.findExposeMetadata(target, key)?.options;
          return !options || this.#matchesGroups(options.groups);
        });
      }
    }

    const { excludePrefixes } = this.#options;
    if (excludePrefixes?.length) {
      keys = keys.filter(key => excludePrefixes.every(prefix => !(key as string).startsWith(prefix)));
    }

    return [...new Set(keys)];
  }
}
