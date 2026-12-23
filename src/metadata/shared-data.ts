import type { ClassTransformerSharedData } from '../interfaces/index.js';
import { getGlobalSlot } from '../utils/global-slot.util.js';

/**
 * The key of the shared data on the global object. The `.v2` names the shape of the data, not the version of the
 * package: every release since 2.0.0 keeps it, and a shape that breaks its readers takes a new key in a major version.
 */
const SHARED_DATA_KEY = Symbol.for('@kken94/class-transformer.metadata-storage.v2');

/**
 * Tells shared data in the shape of version 2, which every release since 2.0.0 reads. WeakMap is the same class for
 * every copy of the library in the process.
 */
function isSharedData(value: unknown): value is ClassTransformerSharedData {
  return (
    typeof value === 'object' &&
    value !== null &&
    Reflect.get(value, 'version') === 2 &&
    Reflect.get(value, 'entries') instanceof WeakMap
  );
}

/**
 * The metadata that every copy of the library loaded in one process shares, from release 2.0.0 on: the first copy to
 * load creates it, and the others use it, whatever their release. Each copy keeps its caches to itself.
 */
export const sharedData: ClassTransformerSharedData = getGlobalSlot(
  SHARED_DATA_KEY,
  (value): ClassTransformerSharedData | undefined => (isSharedData(value) ? value : undefined),
  () => ({ version: 2, revision: 0, entries: new WeakMap() }),
);
