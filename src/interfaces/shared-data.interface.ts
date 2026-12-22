import type { AnyClass } from './class-constructor.type.js';
import type { ExcludeMetadata } from './metadata/exclude-metadata.interface.js';
import type { ExposeMetadata } from './metadata/expose-metadata.interface.js';
import type { TransformMetadata } from './metadata/transform-metadata.interface.js';
import type { TypeMetadata } from './metadata/type-metadata.interface.js';

/**
 * The metadata that every copy of class-transformer loaded in one process shares, from release 1.0.0 on, such as its
 * ESM and its CommonJS builds: what the decorators applied with `experimentalDecorators`, and the `add*Metadata`
 * methods of the storage, added. It is plain data, under
 * `Symbol.for('@kken94/class-transformer.metadata-storage.v1')` of the global object, and each copy reads it with code
 * of its own. The `v1` is the version of this shape, not of the package: the shape only gains optional fields, and one
 * that breaks its readers takes a new key in a major version. Readers use only `get` on its maps.
 */
export interface ClassTransformerSharedData {
  /** The version of this shape: 1 in every release since 1.0.0. */
  readonly version: 1;

  /**
   * Grows with every change of the maps, so that the caches of each copy know when to forget what they found: a
   * library that changes a map increments it. Readers may ignore it.
   */
  revision: number;

  /** The metadata of `@Type()`, by class, then by property name. */
  readonly types: Map<AnyClass, Map<string, TypeMetadata>>;

  /** The metadata of `@Transform()`, by class, then by property name, in the order the decorators were applied. */
  readonly transforms: Map<AnyClass, Map<string, TransformMetadata[]>>;

  /**
   * The metadata of `@Expose()`, by class, then by property name; the key `undefined` holds the decorator of the class
   * itself.
   */
  readonly exposes: Map<AnyClass, Map<string | undefined, ExposeMetadata>>;

  /** The metadata of `@Exclude()`, laid out as `exposes`. */
  readonly excludes: Map<AnyClass, Map<string | undefined, ExcludeMetadata>>;
}

/**
 * The metadata of a decorator that a class keeps itself: standard decorators keep an array of these under
 * `Symbol.for('@kken94/class-transformer.decorator-entries.v1')` of the decorator metadata of their class, in the
 * order they were applied, and a library may write such entries on the classes it makes. They are read like the
 * metadata of the decorators, for the class that has them as its own decorator metadata.
 */
export type DecoratorEntry =
  | {
      /** The decorator: `@Type()`. */
      readonly kind: 'type';
      /** Its metadata, without the class, which is the class that holds the entry. */
      readonly metadata: Omit<TypeMetadata, 'target'>;
    }
  | {
      /** The decorator: `@Transform()`. */
      readonly kind: 'transform';
      /** Its metadata, without the class, which is the class that holds the entry. */
      readonly metadata: Omit<TransformMetadata, 'target'>;
    }
  | {
      /** The decorator: `@Expose()`. */
      readonly kind: 'expose';
      /** Its metadata, without the class, which is the class that holds the entry. */
      readonly metadata: Omit<ExposeMetadata, 'target'>;
    }
  | {
      /** The decorator: `@Exclude()`. */
      readonly kind: 'exclude';
      /** Its metadata, without the class, which is the class that holds the entry. */
      readonly metadata: Omit<ExcludeMetadata, 'target'>;
    };
