import { TransformationType } from '../constants/transformation-type.constant.js';
import type { AnyClass, ClassTransformOptions } from '../interfaces/index.js';
import type { ClassView } from '../metadata/class-view.js';
import { type AnyObject, getOrCreate } from '../utils/index.js';
import { newInstance } from './instances.js';
import { getPlainNames, type PlainNames, takesUnexposed } from './plain-names.js';
import type { KeyExtras } from './property-keys.js';

/**
 * Finds, for one transformation, what chooses the keys of the instances of classes besides their decorators: the
 * declared properties that `excludeExtraneousValues` keeps, and what the keys of plain objects fill with a naming
 * policy, or when `plainToInstance` reads what `instanceToPlain` wrote. It finds what depends on a class once per class.
 */
export class KeyExtrasFinder {
  readonly #type: TransformationType;
  readonly #options: ClassTransformOptions;
  /** Whether the decorators alone do not tell what the keys of plain objects fill, transforming to a class. */
  readonly #readsNames: boolean;
  /** The properties that a new instance of each class has, transforming to a plain object. */
  #probes: Map<AnyClass, ReadonlySet<string>> | undefined;
  /** What the keys of the plain objects of each class fill, transforming to the class. */
  #names: Map<AnyClass, PlainNames> | undefined;

  constructor(type: TransformationType, options: ClassTransformOptions) {
    this.#type = type;
    this.#options = options;
    this.#readsNames =
      type === TransformationType.PLAIN_TO_CLASS &&
      (options.namingPolicy !== undefined || options.direction === 'output');
  }

  /**
   * What chooses the keys of an object besides the decorators of its class.
   *
   * @param view - What the decorators of the class of the object say.
   * @param newValue - The new object being built.
   */
  find(view: ClassView, newValue: AnyObject): KeyExtras {
    const options = this.#options;
    const keepsDeclared = options.excludeExtraneousValues === true && takesUnexposed(view, options);
    const declared = keepsDeclared ? this.#declaredProperties(view.target, newValue) : undefined;
    const plainNames = this.#readsNames
      ? getOrCreate((this.#names ??= new Map<AnyClass, PlainNames>()), view.target, () =>
          getPlainNames(view, Object.keys(newValue), options),
        )
      : undefined;
    return { declared, plainNames };
  }

  /**
   * The properties that a new instance of a class has: the instance being built, or, transforming to a plain object,
   * one instance per class and transformation, made as the instances of the class are made. `createInstance` then
   * receives an empty object as the source, never the instance being transformed, whose extra properties would count as
   * declared if it copied them. A class whose constructor fails without arguments declares none, unless
   * `createInstance` builds the instance.
   */
  #declaredProperties(cls: AnyClass, newValue: AnyObject): ReadonlySet<string> {
    if (this.#type !== TransformationType.CLASS_TO_PLAIN) return new Set(Object.keys(newValue));
    return getOrCreate((this.#probes ??= new Map<AnyClass, ReadonlySet<string>>()), cls, () => {
      let instance: object = {};
      try {
        instance = newInstance(this.#options, cls, {});
      } catch (error) {
        if (this.#options.createInstance !== undefined) throw error;
      }
      return new Set(Object.keys(instance));
    });
  }
}
