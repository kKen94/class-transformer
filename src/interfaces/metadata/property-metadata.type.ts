/**
 * The metadata of `@Expose` or `@Exclude` on a property, as opposed to the one of these decorators on a class.
 */
export type PropertyMetadata<
  T extends {
    /** The name of the decorated property, or undefined for the decorator of a class. */
    propertyName: string | undefined;
  },
> = T & {
  /** The name of the decorated property. */
  propertyName: string;
};
