import type { TransformationType } from '../constants/transformation-type.constant.js';
import type {
  AnyClass,
  ExcludeMetadata,
  ExposeMetadata,
  PropertyMetadata,
  TransformMetadata,
  TypeMetadata,
} from '../interfaces/index.js';
import { forgetClassMetadata, getClassMetadata, getOrCreate } from './class-metadata.js';
import { sharedData } from './shared-data.js';

/**
 * Reads and adds the metadata of the decorated classes. Decorators applied with `experimentalDecorators` add theirs
 * to the data that every copy of the library shares (`ClassTransformerSharedData`); standard decorators keep theirs on
 * the class (`DecoratorEntry`), where the storage reads it when it first looks the class up. Each copy of the library
 * has a storage of its own over the same data, so every method works whichever copy loaded first.
 */
export class MetadataStorage {
  /**
   * Adds the metadata of a `@Type` decorator, which replaces the one already added to the property.
   *
   * @param metadata - The class and the property it decorates, its type function and its options.
   */
  addTypeMetadata(metadata: TypeMetadata): void {
    getOrCreate(sharedData.types, metadata.target, () => new Map()).set(metadata.propertyName, metadata);
    sharedData.revision++;
  }

  /**
   * Adds the metadata of a `@Transform` decorator, after the ones already added to the property.
   *
   * @param metadata - The class and the property it decorates, its function and its options.
   */
  addTransformMetadata(metadata: TransformMetadata): void {
    const byProperty = getOrCreate(sharedData.transforms, metadata.target, () => new Map());
    getOrCreate(byProperty, metadata.propertyName, () => []).push(metadata);
    sharedData.revision++;
  }

  /**
   * Adds the metadata of an `@Expose` decorator, which replaces the one already added to the property.
   *
   * @param metadata - The class and the property it decorates, or no property for the class itself, and its options.
   */
  addExposeMetadata(metadata: ExposeMetadata): void {
    getOrCreate(sharedData.exposes, metadata.target, () => new Map()).set(metadata.propertyName, metadata);
    sharedData.revision++;
  }

  /**
   * Adds the metadata of an `@Exclude` decorator, which replaces the one already added to the property.
   *
   * @param metadata - The class and the property it decorates, or no property for the class itself, and its options.
   */
  addExcludeMetadata(metadata: ExcludeMetadata): void {
    getOrCreate(sharedData.excludes, metadata.target, () => new Map()).set(metadata.propertyName, metadata);
    sharedData.revision++;
  }

  /**
   * The `@Transform` metadata of a property that applies to the transformation, in the order to apply it: the one
   * of the ancestors first, and the decorators of a class from top to bottom.
   *
   * @param target - The class.
   * @param propertyName - The name of the property.
   * @param transformationType - The direction of the transformation.
   * @returns A new array, empty when no `@Transform` applies.
   */
  findTransformMetadatas(
    target: AnyClass,
    propertyName: string,
    transformationType: TransformationType,
  ): TransformMetadata[] {
    return [...(getClassMetadata(target).direction(transformationType).transforms.get(propertyName) ?? [])];
  }

  /**
   * The `@Exclude` metadata of a property, from the class or else from its nearest ancestor that has it.
   *
   * @param target - The class.
   * @param propertyName - The name of the property.
   * @returns The metadata, or undefined when no `@Exclude` decorates the property.
   */
  findExcludeMetadata(target: AnyClass, propertyName: string): ExcludeMetadata | undefined {
    return getClassMetadata(target).excludes.get(propertyName);
  }

  /**
   * The `@Expose` metadata of a property, from the class or else from its nearest ancestor that has it.
   *
   * @param target - The class.
   * @param propertyName - The name of the property.
   * @returns The metadata, or undefined when no `@Expose` decorates the property.
   */
  findExposeMetadata(target: AnyClass, propertyName: string): ExposeMetadata | undefined {
    return getClassMetadata(target).exposes.get(propertyName);
  }

  /**
   * The `@Expose` metadata that gives a property of the class or of its ancestors the name given.
   *
   * @param target - The class.
   * @param name - The name that the property takes in plain objects.
   * @returns The metadata, or undefined when no `@Expose` gives that name.
   */
  findExposeMetadataByCustomName(target: AnyClass, name: string): PropertyMetadata<ExposeMetadata> | undefined {
    return getClassMetadata(target).exposed.find(metadata => metadata.options.name === name);
  }

  /**
   * The `@Type` metadata of a property, from the class or else from its nearest ancestor that has it.
   *
   * @param target - The class.
   * @param propertyName - The name of the property.
   * @returns The metadata, or undefined when no `@Type` decorates the property.
   */
  findTypeMetadata(target: AnyClass, propertyName: string): TypeMetadata | undefined {
    return getClassMetadata(target).types.get(propertyName);
  }

  /**
   * The strategy that `@Expose` or `@Exclude` on the class itself sets, or without them the one of its nearest ancestor
   * that has one of them: the strategy that the transformations apply to the class.
   *
   * @param target - The class.
   * @returns `'exposeAll'` for `@Expose()`, `'excludeAll'` for `@Exclude()`, and `'none'` with both, or when neither
   * the class nor an ancestor has them.
   */
  getStrategy(target: AnyClass): 'excludeAll' | 'exposeAll' | 'none' {
    return getClassMetadata(target).strategy;
  }

  /**
   * The `@Expose` metadata of the properties of a class and of its ancestors, the ones of the ancestors first.
   *
   * @param target - The class.
   * @returns A new array.
   */
  getExposedMetadatas(target: AnyClass): PropertyMetadata<ExposeMetadata>[] {
    return [...getClassMetadata(target).exposed];
  }

  /**
   * The `@Exclude` metadata of the properties of a class and of its ancestors, the ones of the ancestors first.
   *
   * @param target - The class.
   * @returns A new array.
   */
  getExcludedMetadatas(target: AnyClass): PropertyMetadata<ExcludeMetadata>[] {
    return [...getClassMetadata(target).excluded];
  }

  /**
   * The properties that `@Expose` exposes in the direction given, the ones of the ancestors first.
   *
   * @param target - The class.
   * @param transformationType - The direction of the transformation.
   * @returns A new array of property names.
   */
  getExposedProperties(target: AnyClass, transformationType: TransformationType): string[] {
    return [...getClassMetadata(target).direction(transformationType).exposedProperties];
  }

  /**
   * The properties that `@Exclude` excludes in the direction given, the ones of the ancestors first.
   *
   * @param target - The class.
   * @param transformationType - The direction of the transformation.
   * @returns A new array of property names.
   */
  getExcludedProperties(target: AnyClass, transformationType: TransformationType): string[] {
    return [...getClassMetadata(target).direction(transformationType).excludedProperties];
  }

  /**
   * Forgets all metadata, for every copy of the library loaded in the process. Standard decorators keep theirs on the
   * class, so the storage reads it again when the class is next looked up.
   */
  clear(): void {
    sharedData.types.clear();
    sharedData.transforms.clear();
    sharedData.exposes.clear();
    sharedData.excludes.clear();
    sharedData.revision++;
    forgetClassMetadata();
  }
}
