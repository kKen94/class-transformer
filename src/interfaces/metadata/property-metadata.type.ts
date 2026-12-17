/**
 * The metadata of `@Expose` or `@Exclude` on a property, as opposed to the one of these decorators on a class.
 */
export type PropertyMetadata<T extends { propertyName: string | undefined }> = T & { propertyName: string };
