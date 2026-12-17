/**
 * True when A and B are the same type, false otherwise: `any` equals only `any`, and a subtype is not its supertype.
 * A test states `const check: Equal<Actual, Expected> = true`, which compiles only when they are the same.
 */
export type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
