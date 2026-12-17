// Measures plainToInstance and instanceToPlain with tinybench, on the build in dist/ and on an earlier release, and
// prints how many times faster the build is:
//
//   npm run bench                                compares with the newest earlier release (previous-release.mjs)
//   npm run bench -- class-transformer@0.4.0     compares with any release, or any spec that npm pack accepts
//
// npm run bench builds the package first. The numbers depend on the machine and on what else runs on it: compare
// builds within one run, never numbers of different runs.
import { readFileSync } from 'node:fs';
import * as current from '@kken94/class-transformer';
import { Bench } from 'tinybench';
import { casesOf } from './cases.mjs';
import { loadRelease, previousRelease } from './previous-release.mjs';

/** @typedef {import('./cases.mjs').Library} Library */

/** How long each build runs each case, and how long it warms up first, in milliseconds. */
const TIME = 1000;
const WARMUP_TIME = 250;

// Releases before 1.0 read the declared type of each property that @Type decorates through reflect-metadata, which the
// benchmark does without: every @Type of the cases has a type function, and the declared type it reads is undefined,
// as without emitDecoratorMetadata.
if (!('getMetadata' in Reflect)) Object.assign(Reflect, { getMetadata: () => undefined });

/** @type {{ name: string; version: string }} */
const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const spec = process.argv[2] ?? previousRelease(manifest.name, manifest.version);
console.log(`Comparing the build in dist/ with ${spec}.`);

/** @type {[string, Library][]} */
const builds = [
  ['dist', current],
  [spec, /** @type {Library} */ (loadRelease(spec))],
];
const cases = builds.map(([, library]) => casesOf(library));

/**
 * Runs a case on every build, one after the other, and gives the operations per second of each: the runs divided by
 * the time they took, which averages out the resolution of the timer on the fastest cases.
 *
 * @param {string} name - The name of the case.
 * @returns {{ speeds: number[]; margins: number[] }} The speeds, and the relative margins of error of the mean times.
 */
function measure(name) {
  const bench = new Bench({ name, time: TIME, warmupTime: WARMUP_TIME, throws: true });
  cases.forEach((byName, index) =>
    bench.add(builds[index]?.[0] ?? '', /** @type {() => unknown} */ (byName.get(name))),
  );
  /** @type {{ speeds: number[]; margins: number[] }} */
  const result = { speeds: [], margins: [] };
  for (const task of bench.runSync()) {
    if (task.result.state !== 'completed') {
      throw new Error(`The case "${name}" did not complete: ${task.result.state}.`);
    }
    result.speeds.push(1000 / task.result.latency.mean);
    result.margins.push(task.result.latency.rme);
  }
  return result;
}

/** @param {number} speed - Operations per second. */
const formatSpeed = speed => `${Math.round(speed).toLocaleString('en-US')}/s`;

/** @type {string[][]} */
const rows = [['case', ...builds.map(([name]) => name), 'dist / other']];
for (const name of cases[0]?.keys() ?? []) {
  const { speeds, margins } = measure(name);
  const [mine = 0, other = 0] = speeds;
  const cells = speeds.map((speed, index) => `${formatSpeed(speed)} ±${(margins[index] ?? 0).toFixed(1)}%`);
  rows.push([name, ...cells, `${(mine / other).toFixed(2)}x`]);
}

const widths = rows[0]?.map((_, column) => Math.max(...rows.map(row => row[column]?.length ?? 0))) ?? [];
for (const row of rows) {
  console.log(
    row.map((cell, column) => (column === 0 ? cell.padEnd : cell.padStart).call(cell, widths[column] ?? 0)).join('  '),
  );
}
