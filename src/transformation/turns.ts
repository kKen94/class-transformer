/** The parts of one depth that are ready to run, the first to be ready first. */
interface Queue {
  readonly parts: (() => void)[];
  /** The index of the next part to run. */
  next: number;
}

/**
 * Runs the parts of a transformation that waited for promises, one at a time, the deepest first. A value that leads back
 * to itself through its promises, such as the relations of an entity, thus gets to the `maxDepth` option at once. In the
 * order in which the promises settle, it would first take every way through itself, some more at each level, and fill the
 * memory.
 */
export class Turns {
  /** The queue of each depth. */
  readonly #queues: Queue[] = [];
  #isRunning = false;

  /** Makes room for the part that waits for a promise at a depth. */
  meet(depth: number): void {
    while (this.#queues.length <= depth) this.#queues.push({ parts: [], next: 0 });
  }

  /**
   * Runs a part when its turn comes.
   *
   * @param depth - How deep the part is in the value.
   * @param part - What to run.
   * @returns The promise of what the part returns.
   */
  take(depth: number, part: () => unknown): Promise<unknown> {
    return new Promise((resolve, reject) => {
      this.meet(depth);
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

  /** Takes the next part to run out of the deepest queue that has one. */
  #next(): (() => void) | undefined {
    for (let queue = this.#queues.at(-1); queue !== undefined; queue = this.#queues.at(-1)) {
      const part = queue.parts[queue.next++];
      if (part !== undefined) return part;
      this.#queues.pop();
    }
    return undefined;
  }
}
