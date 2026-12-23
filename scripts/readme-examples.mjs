// The TypeScript examples of README.md, as check-readme.mjs type-checks them against the build in dist/, and as
// create-consumer.mjs writes them into a project that installs the packed package, for CI to type-check them with
// each supported version of TypeScript.
import { readFileSync } from 'node:fs';

/**
 * The names the examples use without declaring them: the plain objects and the instances that an application would
 * have, and the classes that other examples declare. Each example is a module of its own, in which what it declares
 * hides these. The packages that an example imports and this repository does not install are declared here too, with
 * only the members that the examples use.
 */
export const PRELUDE = `declare class User {
  id: number;
  name: string;
  firstName: string;
  lastName: string;
  email: string;
  password: string;
}
declare class Photo {
  id: number;
  filename: string;
}
declare class Album {
  id: number;
  name: string;
  photos: Photo[];
}
declare const user: User;
declare const photo: Photo;
declare const userJson: object;
declare const usersJson: object[];
declare const albumJson: object;
declare const fromPlainUser: object;
declare const order: object;
declare const orders: import('mongodb').Collection;
declare module 'mongodb' {
  export class ObjectId {
    constructor(text?: string);
    static isValid(text: string): boolean;
  }
  export interface Collection {
    insertOne(document: Record<string, unknown>): Promise<unknown>;
  }
}
declare module '@kken94/class-validator' {
  export function IsInstance(type: abstract new (...args: any[]) => unknown): (target: any, context: any) => void;
}
`;

/** The settings of the two compilations, as in a tsconfig.json: standard decorators, and experimentalDecorators. */
export const COMPILER_OPTIONS = {
  standard: {
    target: 'es2022',
    lib: ['es2022', 'dom'],
    module: 'nodenext',
    moduleResolution: 'nodenext',
    types: [],
    strict: true,
    skipLibCheck: false,
    noEmit: true,
  },
  experimental: {
    target: 'es2022',
    lib: ['es2022', 'dom'],
    module: 'nodenext',
    moduleResolution: 'nodenext',
    types: [],
    strict: true,
    skipLibCheck: false,
    noEmit: true,
    experimentalDecorators: true,
    emitDecoratorMetadata: true,
  },
};

const OPENING_FENCE = /^( *)(`{3,}|~{3,})\s*(\S*)/;
const SKIPPED = /^<!-- not compiled: .+ -->$/;

/**
 * Reads the examples of a Markdown file: its code blocks fenced as `typescript` or `ts`, but the ones that follow a
 * line `<!-- not compiled: <reason> -->`.
 *
 * @param {string} path - The Markdown file.
 * @returns {{ line: number; code: string }[]} Each example with the line of the file where its code starts.
 */
export function readExamples(path) {
  const lines = readFileSync(path, 'utf8').split('\n');
  /** @type {{ line: number; code: string }[]} */
  const examples = [];
  for (let index = 0; index < lines.length; index++) {
    const opening = OPENING_FENCE.exec(lines[index] ?? '');
    if (!opening) continue;
    const [, indent = '', fence = '', language] = opening;
    // The block ends at a line of the same fence character, at least as long as the opening fence.
    const closing = lines.findIndex((line, after) => {
      const trimmed = line.trim();
      return after > index && trimmed.length >= fence.length && [...trimmed].every(char => char === fence[0]);
    });
    const end = closing === -1 ? lines.length : closing;
    // Prettier puts a blank line between the comment and the block.
    const before = lines.slice(0, index).findLast(line => line.trim() !== '') ?? '';
    if ((language === 'typescript' || language === 'ts') && !SKIPPED.test(before.trim())) {
      const code = lines.slice(index + 1, end).map(line => line.slice(indent.length));
      examples.push({ line: index + 2, code: code.join('\n') });
    }
    index = end;
  }
  return examples;
}
