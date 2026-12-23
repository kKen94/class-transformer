import type { AnyClass } from './class-constructor.type.js';
import type { DiscriminatorMetadata } from './metadata/discriminator-metadata.interface.js';
import type { ExcludeMetadata } from './metadata/exclude-metadata.interface.js';
import type { ExposeMetadata } from './metadata/expose-metadata.interface.js';
import type { TransformMetadata } from './metadata/transform-metadata.interface.js';
import type { TypeMetadata } from './metadata/type-metadata.interface.js';

/**
 * The metadata that every copy of class-transformer 2.x loaded in one process shares, such as its ESM and its CommonJS
 * builds: the entries of the decorators applied with `experimentalDecorators`. It is plain data, under
 * `Symbol.for('@kken94/class-transformer.metadata-storage.v2')` of the global object, and each copy reads it with code
 * of its own. The `v2` is the version of this shape, not of the package: the shape only gains optional fields, and one
 * that breaks its readers takes a new key in a major version.
 */
export interface ClassTransformerSharedData {
  /** The version of this shape: 2 in every release since 2.0.0. */
  readonly version: 2;

  /**
   * Grows by one with every change of the entries, so that the caches of each copy know when to forget what they found:
   * a library that adds an entry increments it. Readers may ignore it.
   */
  revision: number;

  /**
   * The entries of each class, in the order its decorators were applied: from the bottom one to the top one. The classes
   * are held weakly. Forgetting all metadata puts a new map here, so read the field each time.
   */
  entries: WeakMap<AnyClass, DecoratorEntry[]>;
}

/**
 * What one decorator says, as every copy of the library reads it. The entries of `experimentalDecorators` are in the
 * shared data. Standard decorators keep theirs on the class: an array under
 * `Symbol.for('@kken94/class-transformer.decorator-entries.v2')` of its decorator metadata, in the order they were
 * applied. A library may write entries in either place for the classes it makes. A class has those of the shared data,
 * then those of its own decorator metadata.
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
    }
  | {
      /** The discriminator of the class itself. */
      readonly kind: 'discriminator';
      /** Its metadata, without the class, which is the class that holds the entry. */
      readonly metadata: Omit<DiscriminatorMetadata, 'target'>;
    };
