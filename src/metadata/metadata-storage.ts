import type { TransformationType } from '../constants/transformation-type.constant.js';
import type {
  AnyClass,
  ClassTransformOptions,
  ExposeMetadata,
  PlainPlace,
  PropertyMetadata,
} from '../interfaces/index.js';
import { getPlainNames, plainPathOf } from '../transformation/plain-names.js';
import { getClassMetadata } from './class-metadata.js';
import { sharedData } from './shared-data.js';

/**
 * Answers what the decorators of the classes say, for libraries that describe or check the same plain objects as the
 * transformations: a JSON Schema generator, or a web framework. Each copy of the library has a storage of its own over
 * the metadata that all of them share, so every method answers the same, whichever copy the decorators came from. What
 * the methods return is the caller's: changing it changes no metadata.
 */
export class MetadataStorage {
  /**
   * Where a property is in the plain objects of a transformation with these options. The transformations use the same
   * rules: `@Expose`, `@Exclude`, their groups, versions and directions, the strategies, `excludePrefixes`,
   * `excludeExtraneousValues`, `ignoreDecorators` and `namingPolicy`. For `instanceToInstance` it is the name of the
   * property in the class. A property that no decorator names is answered as one that the instances have, since a
   * field of a class leaves no trace.
   *
   * @param target - The class.
   * @param propertyName - The name of the property in the class.
   * @param transformationType - The direction of the transformation.
   * @param options - The options of the transformation. With `direction: 'output'`, `plainToInstance` has the places of
   * `instanceToPlain`.
   * @returns The place, or undefined when the transformation leaves the property out.
   * @throws TypeError when the transformation throws one, since a name that the naming policy makes is taken twice.
   */
  findPlainPlace(
    target: AnyClass,
    propertyName: string,
    transformationType: TransformationType,
    options: ClassTransformOptions = {},
  ): PlainPlace | undefined {
    const view = getClassMetadata(target).view(transformationType, options);
    // Fails as the transformation does when two of the properties take one name.
    if (options.namingPolicy !== undefined) getPlainNames(view, [propertyName], options);
    const path = plainPathOf(view, propertyName, options);
    if (path === undefined) return undefined;
    return { path: typeof path === 'string' ? [path] : [...path] };
  }

  /**
   * Every `@Expose` on the properties of a class and of its ancestors, whatever its direction, its groups and its
   * versions: those of the ancestors first.
   *
   * @param target - The class.
   */
  getExposedMetadatas(target: AnyClass): PropertyMetadata<ExposeMetadata>[] {
    return getClassMetadata(target).exposes.map(expose => {
      const { groups, path, ...options } = expose.options;
      return {
        ...expose,
        options: { ...options, ...(groups && { groups: [...groups] }), ...(path && { path: [...path] }) },
      };
    });
  }

  /**
   * Forgets all metadata, for every copy of the library loaded in the process. Standard decorators keep theirs on the
   * class, so it is read again when the class is next looked up.
   */
  clear(): void {
    sharedData.entries = new WeakMap();
    sharedData.revision++;
  }
}
