import type { ClassTransformerSharedData } from '../interfaces/index.js';
import { getGlobalSlot } from '../utils/global-slot.util.js';

/**
 * The key of the shared data on the global object. The `.v1` names the shape of the data, which every 1.x release
 * keeps: changing it takes a new major version and a new key.
 */
const SHARED_DATA_KEY = Symbol.for('@kken94/class-transformer.metadata-storage.v1');

/** The fields of the shared data that hold maps. */
const MAP_FIELDS = ['types', 'transforms', 'exposes', 'excludes'] as const;

/**
 * Tells shared data in the shape of version 1, which every 1.x release reads: its four maps are maps. Map is the same
 * class for every copy of the library in the process.
 */
function isSharedData(value: unknown): value is ClassTransformerSharedData {
  return (
    typeof value === 'object' &&
    value !== null &&
    Reflect.get(value, 'version') === 1 &&
    MAP_FIELDS.every(field => Reflect.get(value, field) instanceof Map)
  );
}

/**
 * The shared data that another copy left on the global object, when it has the shape of version 1. Data created
 * without the counter of changes, as a reader that only fills the maps may create it, gets one here.
 */
function readSharedData(value: unknown): ClassTransformerSharedData | undefined {
  if (!isSharedData(value)) return undefined;
  if (typeof Reflect.get(value, 'revision') !== 'number') value.revision = 0;
  return value;
}

/**
 * The metadata that every copy of this major version loaded in one process shares: the first copy to load creates it,
 * and the others use it, whatever their release. Each copy keeps its caches to itself.
 */
export const sharedData: ClassTransformerSharedData = getGlobalSlot(SHARED_DATA_KEY, readSharedData, () => ({
  version: 1,
  revision: 0,
  types: new Map(),
  transforms: new Map(),
  exposes: new Map(),
  excludes: new Map(),
}));
