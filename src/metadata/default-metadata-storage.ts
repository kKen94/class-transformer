import { MetadataStorage } from './metadata-storage.js';

/**
 * The storage the decorators keep their metadata in. Each copy of the library loaded in one process, such as its ESM
 * and its CommonJS build, has its own, and all of them read and write the same shared data.
 */
export const defaultMetadataStorage: MetadataStorage = new MetadataStorage();
