import type {
  AnyClass,
  ExcludeMetadata,
  ExposeMetadata,
  TransformMetadata,
  TypeMetadata,
} from '../interfaces/index.js';

const SymbolWithMetadata = Symbol as SymbolConstructor & { metadata?: symbol };

// TypeScript attaches the metadata of standard decorators to a class only if Symbol.metadata exists, and Node.js 22
// to 26 do not define it. Babel and esbuild fall back to the same registered symbol.
SymbolWithMetadata.metadata ??= Symbol.for('Symbol.metadata');

/**
 * The key of the entries of this library in the decorator metadata of a class.
 */
const ENTRIES = Symbol.for('@kken94/class-transformer.decorator-entries.v1');

/**
 * The metadata of a standard decorator, which cannot know its class yet.
 */
export type StandardEntry =
  | { kind: 'type'; metadata: Omit<TypeMetadata, 'target'> }
  | { kind: 'transform'; metadata: Omit<TransformMetadata, 'target'> }
  | { kind: 'expose'; metadata: Omit<ExposeMetadata, 'target'> }
  | { kind: 'exclude'; metadata: Omit<ExcludeMetadata, 'target'> };

type MetadataObject = Record<PropertyKey, unknown>;

/**
 * Adds an entry to the decorator metadata of the class being defined. The metadata storage reads the entries when
 * the class is first looked up.
 */
export function addStandardEntry(decorator: string, context: DecoratorContext, entry: StandardEntry): void {
  const metadata: MetadataObject | undefined = context.metadata;
  if (metadata === undefined) {
    throw new TypeError(
      `@${decorator}() needs decorator metadata, which this compiler does not provide: use TypeScript 5.2 or later, ` +
        'or experimentalDecorators.'
    );
  }
  // The metadata object of a subclass inherits from the one of its parent: never add to the entries of the parent.
  if (!Object.hasOwn(metadata, ENTRIES)) metadata[ENTRIES] = [];
  (metadata[ENTRIES] as StandardEntry[]).push(entry);
}

/**
 * The entries that standard decorators added to this class itself, not to its parents. Undefined while the class has
 * no decorator metadata of its own: it has no standard decorators, or it is still being defined.
 */
export function getOwnStandardEntries(target: AnyClass): readonly StandardEntry[] | undefined {
  const key = SymbolWithMetadata.metadata;
  if (key === undefined || !Object.hasOwn(target, key)) return undefined;
  const metadata = (target as unknown as Record<symbol, MetadataObject | null>)[key];
  if (!metadata || !Object.hasOwn(metadata, ENTRIES)) return [];
  return metadata[ENTRIES] as StandardEntry[];
}
