/**
 * The direction of a transformation, as transform functions receive it in `TransformFnParams.type`.
 */
export const TransformationType = {
  PLAIN_TO_CLASS: 0,
  CLASS_TO_PLAIN: 1,
  CLASS_TO_CLASS: 2,
} as const;

export type TransformationType = (typeof TransformationType)[keyof typeof TransformationType];
