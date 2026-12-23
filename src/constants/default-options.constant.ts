import type { ClassTransformOptions } from '../interfaces/index.js';

/**
 * The deepest nesting a value may have when the options leave `maxDepth` out: 64 levels, as in System.Text.Json.
 */
export const DEFAULT_MAX_DEPTH = 64;

/**
 * The options every transformation starts from.
 */
export const defaultOptions: ClassTransformOptions = {
  context: undefined,
  direction: 'input',
  enableCircularCheck: false,
  enableImplicitConversion: false,
  excludeExtraneousValues: false,
  excludePrefixes: undefined,
  exposeDefaultValues: false,
  exposeNullFields: true,
  exposeUnsetFields: true,
  groups: undefined,
  ignoreDecorators: false,
  keepInstancesOf: undefined,
  maxDepth: DEFAULT_MAX_DEPTH,
  strategy: undefined,
  targetMaps: undefined,
  version: undefined,
};
