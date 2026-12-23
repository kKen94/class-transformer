import type { TransformationType } from '../constants/transformation-type.constant.js';
import type {
  AnyClass,
  ClassTransformOptions,
  DeclaredType,
  ExposeMetadata,
  PlainPlace,
  PropertyMetadata,
  ResolvedDiscriminator,
} from '../interfaces/index.js';
import { getPlainNames, plainPathOf } from '../transformation/plain-names.js';
import { getDeclaredClass } from '../transformation/type-help.js';
import { getClassMetadata } from './class-metadata.js';
import { sharedData } from './shared-data.js';
import { getSubtypes, type Subtypes } from './subtypes.js';

/** A discriminator for a reader, whose changes to it reach no metadata. */
function toResolved({ property, list, fallback }: Subtypes, keepDiscriminatorProperty: boolean): ResolvedDiscriminator {
  return { property, subTypes: list.map(subtype => ({ ...subtype })), fallback, keepDiscriminatorProperty };
}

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
   * @returns The place, and whether a condition of `@Exclude` may leave the property out of some objects; or undefined
   * when the transformation leaves it out of all of them.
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
    return {
      path: typeof path === 'string' ? [path] : [...path],
      conditional: view.conditions?.has(propertyName) === true,
      transformed: view.transforms.has(propertyName),
    };
  }

  /**
   * What `@Type` says of a property before any value is there. Ask it instead of calling a type function: one that
   * chooses the class from the value would answer with the class of its last branch.
   *
   * @param target - The class.
   * @param propertyName - The name of the property in the class.
   * @returns What `@Type` says, or undefined for a property without one. Its `type` is undefined when only the value
   * can tell the class.
   */
  findDeclaredType(target: AnyClass, propertyName: string): DeclaredType | undefined {
    const metadata = getClassMetadata(target).types.get(propertyName);
    return metadata && { type: getDeclaredClass(metadata), collection: metadata.options.collection };
  }

  /**
   * How the values of a property, or the plain objects of a class, name their class. A reader asks first for the
   * property, which finds the `discriminator` option of its `@Type`, then for the class that `findDeclaredType` names,
   * which finds the `@Discriminator` of the class or of the ancestor that has it. The answer lists what
   * `plainToInstance` accepts there: for a class, only the subtypes that are the class or extend it. The first call may
   * be the one that calls the functions of the discriminator.
   *
   * @param target - The class: any that `findDeclaredType` names, `BigInt` too, which has none.
   * @param propertyName - The name of the property in the class; leave it out to ask for the class itself.
   * @throws TypeError when the declaration is wrong, as in a subtype without a class or two `@Discriminator` in one
   * hierarchy.
   */
  findDiscriminator(target: AnyClass | BigIntConstructor, propertyName?: string): ResolvedDiscriminator | undefined {
    const metadata = getClassMetadata(target as AnyClass);
    if (propertyName === undefined) {
      const { discriminator } = metadata;
      return discriminator && toResolved(discriminator.accepted, discriminator.keepsProperty);
    }
    const type = metadata.types.get(propertyName);
    if (type?.options.discriminator === undefined) return undefined;
    const { discriminator, keepDiscriminatorProperty } = type.options;
    return toResolved(getSubtypes(discriminator, type), keepDiscriminatorProperty === true);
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
