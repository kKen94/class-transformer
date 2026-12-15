import { readdirSync } from 'node:fs';
import { join, sep } from 'node:path';

// The naming convention of the project, checked on every file so that it holds as the code grows:
// - every file and folder under src/, test/ and scripts/ is named in dash-case: lowercase words joined by dashes, then
//   dot-separated parts such as a role suffix and the extension (metadata-storage.ts, expose.decorator.ts);
// - in src/, a role suffix and the folder of that role go together, both ways: .decorator.ts files sit in a decorators
//   folder, .util.ts in utils, .constant.ts in constants, .interface.ts and .type.ts in interfaces, and every file in
//   those folders except index.ts carries a suffix of its folder.
// Each check also fails when it sees no file, so that a renamed folder cannot make it pass by matching nothing.

const ROOT = join(__dirname, '..');
const CHECKED_FOLDERS = ['src', 'test', 'scripts'];
const DASH_CASE = /^[a-z0-9]+(?:-[a-z0-9]+)*(?:\.[a-z0-9]+(?:-[a-z0-9]+)*)*$/;
const FOLDER_OF_ROLE: Record<string, string> = {
  decorator: 'decorators',
  util: 'utils',
  constant: 'constants',
  interface: 'interfaces',
  type: 'interfaces',
};

/**
 * Lists the files and folders under a folder of the repository.
 *
 * @param folder - A folder at the root of the repository, such as `src`.
 * @returns Their paths from the repository root, with forward slashes on every platform.
 */
function pathsUnder(folder: string): string[] {
  return readdirSync(join(ROOT, folder), { recursive: true, encoding: 'utf8' }).map(
    path => `${folder}/${path.split(sep).join('/')}`
  );
}

/**
 * Reads the role suffix of a file name: `decorator` in `expose.decorator.ts`, none in `metadata-storage.ts`.
 *
 * @param path - A file path.
 * @returns The part before the extension when the name has one, otherwise undefined.
 */
function roleOf(path: string): string | undefined {
  const parts = (path.split('/').at(-1) ?? '').split('.');
  return parts.length > 2 ? parts.at(-2) : undefined;
}

/**
 * Lists the folders a path sits in.
 *
 * @param path - A file path from the repository root.
 * @returns Its folder names, from the outermost.
 */
function foldersOf(path: string): string[] {
  return path.split('/').slice(0, -1);
}

const sourceFiles = pathsUnder('src').filter(path => path.endsWith('.ts'));

describe('file names', () => {
  it.each(CHECKED_FOLDERS)('names every file and folder under %s/ in dash-case', folder => {
    const paths = pathsUnder(folder);

    expect(paths.length).toBeGreaterThan(0);
    expect(paths.filter(path => path.split('/').some(segment => !DASH_CASE.test(segment)))).toEqual([]);
  });

  it.each(Object.entries(FOLDER_OF_ROLE))('keeps the .%s.ts files of src/ in a %s folder', (role, folder) => {
    const files = sourceFiles.filter(path => roleOf(path) === role);

    expect(files.length).toBeGreaterThan(0);
    expect(files.filter(path => !foldersOf(path).includes(folder))).toEqual([]);
  });

  it.each([...new Set(Object.values(FOLDER_OF_ROLE))])(
    'gives every file of a %s folder in src/ the suffix of the folder',
    folder => {
      const roles = Object.keys(FOLDER_OF_ROLE).filter(role => FOLDER_OF_ROLE[role] === folder);
      const files = sourceFiles.filter(path => foldersOf(path).includes(folder) && !path.endsWith('/index.ts'));

      expect(files.length).toBeGreaterThan(0);
      expect(files.filter(path => !roles.includes(roleOf(path) ?? ''))).toEqual([]);
    }
  );
});
