import { TransformationType } from '../constants/transformation-type.constant.js';
import type {
  AnyClass,
  ExcludeMetadata,
  ExposeMetadata,
  TransformMetadata,
  TypeMetadata,
} from '../interfaces/index.js';
import { getOwnStandardEntries, type StandardEntry } from './standard-metadata.js';

type ByClass<T> = Map<AnyClass, Map<string | undefined, T>>;

/**
 * Tells whether the metadata of `@Expose`, `@Exclude` or `@Transform` applies to a transformation: their
 * `toClassOnly` and `toPlainOnly` options limit them to one direction.
 */
function appliesTo(
  options: { toClassOnly?: boolean; toPlainOnly?: boolean },
  transformationType: TransformationType
): boolean {
  const { toClassOnly, toPlainOnly } = options;
  if (toClassOnly === true && toPlainOnly === true) return true;
  if (toClassOnly === true) return transformationType !== TransformationType.CLASS_TO_PLAIN;
  if (toPlainOnly === true) return transformationType === TransformationType.CLASS_TO_PLAIN;
  return true;
}

function getOrCreate<K, V>(map: Map<K, V>, key: K, create: () => NoInfer<V>): V {
  let value = map.get(key);
  if (value === undefined) {
    value = create();
    map.set(key, value);
  }
  return value;
}

/**
 * Keeps the metadata of the decorated classes. Decorators applied with `experimentalDecorators` add it directly;
 * standard decorators leave it on the class, and the storage reads it the first time it looks the class up.
 */
export class MetadataStorage {
  readonly #typeMetadatas: ByClass<TypeMetadata> = new Map();
  readonly #transformMetadatas: ByClass<TransformMetadata[]> = new Map();
  readonly #exposeMetadatas: ByClass<ExposeMetadata> = new Map();
  readonly #excludeMetadatas: ByClass<ExcludeMetadata> = new Map();
  readonly #ancestors = new Map<AnyClass, AnyClass[]>();
  /** The classes whose standard decorator metadata has been read. */
  #imported = new WeakSet<AnyClass>();
  /** The classes whose standard decorator metadata, and the one of all their ancestors, has been read. */
  #importedWithAncestors = new WeakSet<AnyClass>();

  addTypeMetadata(metadata: TypeMetadata): void {
    getOrCreate(this.#typeMetadatas, metadata.target, () => new Map()).set(metadata.propertyName, metadata);
  }

  addTransformMetadata(metadata: TransformMetadata): void {
    const byProperty = getOrCreate(this.#transformMetadatas, metadata.target, () => new Map());
    getOrCreate(byProperty, metadata.propertyName, () => []).push(metadata);
  }

  addExposeMetadata(metadata: ExposeMetadata): void {
    getOrCreate(this.#exposeMetadatas, metadata.target, () => new Map()).set(metadata.propertyName, metadata);
  }

  addExcludeMetadata(metadata: ExcludeMetadata): void {
    getOrCreate(this.#excludeMetadatas, metadata.target, () => new Map()).set(metadata.propertyName, metadata);
  }

  /**
   * The `@Transform` metadata of a property that applies to the transformation, in the order to apply it: the one
   * of the ancestors first, and the decorators of a class from top to bottom.
   */
  findTransformMetadatas(
    target: AnyClass,
    propertyName: string,
    transformationType: TransformationType
  ): TransformMetadata[] {
    this.#import(target);
    const fromAncestors = this.#getAncestors(target).flatMap(
      ancestor => this.#transformMetadatas.get(ancestor)?.get(propertyName) ?? []
    );
    const fromTarget = this.#transformMetadatas.get(target)?.get(propertyName) ?? [];
    // Decorators run from bottom to top: reversing their metadata applies them from top to bottom.
    return [...fromAncestors.reverse(), ...[...fromTarget].reverse()].filter(metadata =>
      appliesTo(metadata.options, transformationType)
    );
  }

  findExcludeMetadata(target: AnyClass, propertyName: string): ExcludeMetadata | undefined {
    return this.#find(this.#excludeMetadatas, target, propertyName);
  }

  findExposeMetadata(target: AnyClass, propertyName: string): ExposeMetadata | undefined {
    return this.#find(this.#exposeMetadatas, target, propertyName);
  }

  findExposeMetadataByCustomName(target: AnyClass, name: string): PropertyMetadata<ExposeMetadata> | undefined {
    return this.getExposedMetadatas(target).find(metadata => metadata.options.name === name);
  }

  findTypeMetadata(target: AnyClass, propertyName: string): TypeMetadata | undefined {
    return this.#find(this.#typeMetadatas, target, propertyName);
  }

  /**
   * The strategy that `@Expose` or `@Exclude` on the class itself sets; 'none' without them, or with both.
   */
  getStrategy(target: AnyClass): 'excludeAll' | 'exposeAll' | 'none' {
    this.#import(target);
    const exclude = this.#excludeMetadatas.get(target)?.get(undefined);
    const expose = this.#exposeMetadatas.get(target)?.get(undefined);
    if ((exclude && expose) || (!exclude && !expose)) return 'none';
    return exclude ? 'excludeAll' : 'exposeAll';
  }

  getExposedMetadatas(target: AnyClass): PropertyMetadata<ExposeMetadata>[] {
    return this.#getAll(this.#exposeMetadatas, target);
  }

  getExcludedMetadatas(target: AnyClass): PropertyMetadata<ExcludeMetadata>[] {
    return this.#getAll(this.#excludeMetadatas, target);
  }

  getExposedProperties(target: AnyClass, transformationType: TransformationType): string[] {
    return this.getExposedMetadatas(target)
      .filter(metadata => appliesTo(metadata.options, transformationType))
      .map(metadata => metadata.propertyName);
  }

  getExcludedProperties(target: AnyClass, transformationType: TransformationType): string[] {
    return this.getExcludedMetadatas(target)
      .filter(metadata => appliesTo(metadata.options, transformationType))
      .map(metadata => metadata.propertyName);
  }

  /**
   * Forgets all metadata. Standard decorators keep theirs on the class, so the storage reads it again when the class
   * is next looked up.
   */
  clear(): void {
    this.#typeMetadatas.clear();
    this.#transformMetadatas.clear();
    this.#exposeMetadatas.clear();
    this.#excludeMetadatas.clear();
    this.#ancestors.clear();
    this.#imported = new WeakSet();
    this.#importedWithAncestors = new WeakSet();
  }

  /**
   * The metadata of the properties of a class and of its ancestors, the ones of the ancestors first.
   */
  #getAll<T extends { propertyName: string | undefined }>(
    metadatas: ByClass<T>,
    target: AnyClass
  ): PropertyMetadata<T>[] {
    this.#import(target);
    return [...this.#getAncestors(target), target].flatMap(cls =>
      [...(metadatas.get(cls)?.values() ?? [])].filter(
        (metadata): metadata is PropertyMetadata<T> => metadata.propertyName !== undefined
      )
    );
  }

  /**
   * The metadata of a property, from the class or else from its nearest ancestor that has it.
   */
  #find<T>(metadatas: ByClass<T>, target: AnyClass, propertyName: string): T | undefined {
    this.#import(target);
    for (const cls of [target, ...this.#getAncestors(target)]) {
      const metadata = metadatas.get(cls)?.get(propertyName);
      if (metadata) return metadata;
    }
    return undefined;
  }

  /**
   * The ancestors of a class, the nearest first.
   */
  #getAncestors(target: AnyClass): AnyClass[] {
    // Other libraries may pass anything; class-validator-jsonschema, for example, passes schema names.
    if (typeof target !== 'function') return [];
    let ancestors = this.#ancestors.get(target);
    if (!ancestors) {
      ancestors = [];
      for (
        let base: unknown = Object.getPrototypeOf(target);
        typeof base === 'function' && base.prototype !== undefined;
        base = Object.getPrototypeOf(base)
      ) {
        ancestors.push(base as AnyClass);
      }
      this.#ancestors.set(target, ancestors);
    }
    return ancestors;
  }

  /**
   * Adds the metadata that standard decorators left on a class and on its ancestors.
   */
  #import(target: AnyClass): void {
    if (typeof target !== 'function' || this.#importedWithAncestors.has(target)) return;
    let complete = true;
    for (const cls of [target, ...this.#getAncestors(target)]) {
      if (this.#imported.has(cls)) continue;
      const entries = getOwnStandardEntries(cls);
      if (entries === undefined) {
        // Without metadata of its own, the class may still be in the middle of its definition: look again next time.
        complete = false;
        continue;
      }
      this.#imported.add(cls);
      for (const entry of entries) this.#addEntry(cls, entry);
    }
    if (complete) this.#importedWithAncestors.add(target);
  }

  #addEntry(target: AnyClass, entry: StandardEntry): void {
    switch (entry.kind) {
      case 'type':
        this.addTypeMetadata({ ...entry.metadata, target });
        break;
      case 'transform':
        this.addTransformMetadata({ ...entry.metadata, target });
        break;
      case 'expose':
        this.addExposeMetadata({ ...entry.metadata, target });
        break;
      case 'exclude':
        this.addExcludeMetadata({ ...entry.metadata, target });
        break;
    }
  }
}

/**
 * Metadata of a property, as opposed to the one of `@Expose` or `@Exclude` on a class.
 */
export type PropertyMetadata<T extends { propertyName: string | undefined }> = T & { propertyName: string };
