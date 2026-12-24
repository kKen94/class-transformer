/** The parts of one depth that are ready to run, the first to be ready first. */
interface Queue {
  readonly parts: (() => void)[];
  /** The index of the next part to run. */
  next: number;
}

/** How many promises of the application may be on their way for the parts of a transformation to go on. */
const MOST_AWAITED = 1_000;

/**
 * Runs the parts of a transformation that waited for promises, one at a time, the deepest first. A value that leads back
 * to itself through its promises, such as the relations of an entity, thus gets to the `maxDepth` option soon. In the
 * order in which the promises settle, it would first take every way through itself, some more at each level, and fill the
 * memory.
 *
 * The promises of real work, such as the queries of the relations, settle after the parts that are ready. While many of
 * them are on their way the parts wait, so that those which they lead to, deeper, go first.
 */
export class Turns {
  /** The queue of each depth. */
  readonly #queues: Queue[] = [];
  #isRunning = false;
  /** How many promises of the application are on their way. */
  #awaited = 0;

  /**
   * Meets a promise, whose part `take` runs once it resolves.
   *
   * @param depth - How deep the part is in the value.
   * @param isAwaited - Whether the promise is one of the application, which settles without the other parts.
   */
  meet(depth: number, isAwaited: boolean): void {
    while (this.#queues.length <= depth) this.#queues.push({ parts: [], next: 0 });
    if (isAwaited) this.#awaited++;
  }

  /**
   * Runs the part of a promise that has resolved, when its turn comes.
   *
   * @param depth - How deep the part is in the value.
   * @param isAwaited - What `meet` was told of the promise.
   * @param part - What to run.
   * @returns The promise of what the part returns.
   */
  take(depth: number, isAwaited: boolean, part: () => unknown): Promise<unknown> {
    if (isAwaited) this.#awaited--;
    return new Promise((resolve, reject) => {
      this.meet(depth, false);
      this.#queues[depth]?.parts.push(() => {
        try {
          resolve(part());
        } catch (error) {
          // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors -- What the part throws, as it is.
          reject(error);
        }
      });
      if (!this.#isRunning) void this.#runAll();
    });
  }

  async #runAll(): Promise<void> {
    this.#isRunning = true;
    for (let part = this.#next(); part !== undefined; part = this.#next()) {
      const { length } = this.#queues;
      part();
      // The promises that the part met, deeper than itself, may have settled already: what waits for them goes first.
      // After a part that met none the next one runs at once, so that what they ask of a loader makes one batch.
      if (this.#queues.length > length) await Promise.resolve();
    }
    this.#isRunning = false;
  }

  /** Takes the next part to run out of the deepest queue that has one, unless the parts wait. */
  #next(): (() => void) | undefined {
    if (this.#awaited >= MOST_AWAITED) return undefined;
    for (let queue = this.#queues.at(-1); queue !== undefined; queue = this.#queues.at(-1)) {
      const part = queue.parts[queue.next++];
      if (part !== undefined) return part;
      this.#queues.pop();
    }
    return undefined;
  }
}
