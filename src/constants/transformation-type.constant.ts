/**
 * The direction of a transformation, as transform functions receive it in `TransformFnParams.type`.
 */
export const TransformationType = {
  /** From a plain object to an instance of a class: `plainToInstance`. */
  PLAIN_TO_CLASS: 0,
  /** From an instance of a class to a plain object: `instanceToPlain`. */
  CLASS_TO_PLAIN: 1,
  /** From an instance of a class to a new instance of its class: `instanceToInstance`. */
  CLASS_TO_CLASS: 2,
} as const;

/** The value of one of the directions of {@link TransformationType}. */
export type TransformationType = (typeof TransformationType)[keyof typeof TransformationType];
