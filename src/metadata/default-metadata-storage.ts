import { MetadataStorage } from './metadata-storage.js';

/**
 * The global object holds the storage, so that every copy of this major version loaded in one process, such as its
 * ESM and its CommonJS build, shares the metadata of the decorators.
 */
const STORAGE_KEY = Symbol.for('@kken94/class-transformer.metadata-storage.v1');
const globalScope = globalThis as unknown as Record<symbol, MetadataStorage | undefined>;

/**
 * The storage the decorators keep their metadata in.
 */
export const defaultMetadataStorage: MetadataStorage = (globalScope[STORAGE_KEY] ??= new MetadataStorage());
