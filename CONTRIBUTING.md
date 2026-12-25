# Contributing

This is a maintained fork of [typestack/class-transformer](https://github.com/typestack/class-transformer), published on
npm as `@kken94/class-transformer`. Everyone who takes part follows the [code of conduct](CODE_OF_CONDUCT.md).

## Issues

- Search the open and closed issues first.
- Use the issue forms: a bug report needs the version, the environment and a minimal reproduction.
- Report security vulnerabilities privately, as described in [SECURITY.md](SECURITY.md).

## Branches

- `develop` takes the pull requests.
- `main` is the release branch. It moves to the commit of a release, and every release tag `v<version>` points to one of
  its commits. The links of the README point to `main`, so they show the files of the latest release.
- When only the documentation has changed since a release, `main` moves to `develop` without a new version, so that a
  correction reaches the readers. `git diff --stat v<version> develop -- src package.json` must print nothing. Then the
  commands of step 2 of [Releasing](#releasing) are enough: without a tag, CD publishes nothing.

## Pull requests

1. For anything bigger than a small fix, open an issue first to agree on the approach.
2. Fork the repository and branch from `develop`.
3. Use the Node.js version in `.nvmrc` (`nvm use`), then run `npm ci`. Its `prepare` script installs two git hooks: the
   pre-commit hook runs secretlint, Prettier and ESLint on the staged files, and the commit-msg hook checks the message
   with commitlint, which expects a [Conventional Commit](https://www.conventionalcommits.org/).
4. Make the change with its tests. A bug fix comes with a test that fails without the fix.
5. Run the checks of the repository, which also build the package and check its exports:

   ```bash
   npm run verify
   ```

   The tests in `test/functional` run twice, with standard decorators and with `experimentalDecorators`. Put a test that
   applies to one implementation only in `test/standard-decorators` or `test/experimental-decorators`. Jest runs the
   tests in a random order and prints its seed: `npm test -- --seed=<seed>` runs them again in the same order.

6. Open the pull request against `develop`. Its title becomes the commit message, so write it as a Conventional Commit,
   for example `fix: keep Date values in nested arrays`. CI checks it with commitlint.

The README is the front page, and [docs/](docs) holds the guides. A change of what the library does updates the guide
that describes it, the documentation comment and CHANGELOG.md; one that can break something, MIGRATION.md too.

### The tools

Development needs Node.js `^22.22.1 || >=24`, because lint-staged 17 needs Node.js 22.22.1 or later and ESLint 10 does
not support Node.js 23. The range is declared in `devEngines`, so npm 11 stops `npm ci` and `npm run` on another
version. TypeScript is pinned to `~6.0.3`, because typescript-eslint 8 supports TypeScript below 6.1 and ts-jest 29
below 7.

### What the checks expect

- **Documents.** `npm run check:documents` follows every link to a file of the repository, and its heading. It holds
  README.md to 300 lines and 20,000 characters, a guide to 600 lines, and a table to three columns and cells of 120
  characters. A new guide needs a row in the table of the README. A guide of docs/ is never renamed: the other two
  packages link to it.
- **Examples.** `npm run check:package` compiles every `typescript` code block of README.md, MIGRATION.md and docs/
  against the build, with both decorator implementations. `scripts/example-settings.mjs` declares the names the examples
  share, such as `User` and `userJson`, and the packages that an example imports but this repository does not install,
  such as `mongodb`. A block that cannot compile on its own, such as a fragment, gets the comment
  `<!-- not compiled: <reason> -->` just before it. The recipes of docs/recipes.md run in
  `test/functional/recipes.spec.ts`.
- **Size budgets.** `scripts/check-builds.mjs` bundles each entry of the package for the browser with esbuild, fails if
  a module of Node.js reaches the bundle, and holds the budgets of the bundle and of the tarball. A change that needs
  more raises the number in the same pull request, and says why.
- **Packing.** `scripts/pack.mjs` packs the tarball that CD publishes, and the package checks and the clean install of
  CI pack theirs with it. It leaves out of the packed package.json the scripts that npm runs when it installs a package,
  such as `prepare`, which installs the git hooks of this repository: npm warns the users of a package that has them,
  unless their allowScripts covers them. The package checks install the tarball in a new project with
  `--strict-allow-scripts`, which fails on any.
- **Documentation comments.** Every export, and every member of an exported class, interface or object, has a TSDoc
  comment. `npm run docs` builds the API reference with TypeDoc into `api-docs/`, which git ignores, and fails on any
  warning, such as a missing comment or a link to a name that does not exist.
- **Size of the code.** ESLint caps a file at 400 lines and a function at 50, blank lines and comments aside; the tests
  are exempt.
- **The project itself.** The specs directly in `test/` check the names and folders of the files (`naming.spec.ts`, with
  the settings of this repository in `naming.config.ts`), and that no module of `src/` imports itself through other
  modules (`import-cycles.spec.ts`).
- **Time zone.** The tests run in the America/St_Johns time zone unless `TZ` names another one.
- **Unused code.** Knip fails on files, exports and dependencies that nothing uses.
- **Dependencies.** A new dependency of the package needs a license that `scripts/check-licenses.mjs` accepts. Every
  action in `.github/workflows` is pinned to a full commit SHA, with its version in a comment.
- **Public types.** `test/types` holds the type tests of the public API, which `npm run typecheck` compiles with both
  decorator implementations: a change of the public types updates them, and the CHANGELOG lists it.
- **Shared data.** The shared data and the decorator entries are read by @kken94/class-validator: change them only as
  [the metadata guide](docs/metadata.md#versions-of-the-data) allows, and update its fixture.
- **Coverage.** The tests run every statement, branch, function and line of `src/`, and Jest fails the run below that: a
  change comes with the tests of the code it adds.
- **Property tests.** `test/functional/property-based.spec.ts` checks with fast-check the rules that hold for whole
  ranges of values, such as the conversions and the round trips: a failure prints the smallest value that breaks the
  rule, and the seed that repeats the run.
- **Speed.** `npm run bench` compares the transformations of the build in `dist/` with the previous release, which it
  fetches from npm into a temporary folder, or with the release that `npm run bench -- <spec>` names: run it before and
  after a change to the transformation or to the metadata storage. It prints how many times faster `dist/` is. The
  numbers depend on the machine: compare builds within one run.
- **Release notes.** CD writes the notes of the GitHub release from the section of the version in CHANGELOG.md and the
  link definitions of the file, and GitHub refuses release notes over 125,000 characters. `scripts/check-changelog.mjs`
  fails when a section would be longer: a long text, such as the migration guide in [MIGRATION.md](MIGRATION.md), goes
  to a file of its own, which the section links with an absolute URL, since the notes are read outside the repository.
  An entry says what changes, in three lines at most, and the guide what to do. The section of a version stays within
  150 lines.

Besides `npm run verify`, CI runs:

- the tests on Node.js 22.12.0, the oldest version the package supports, and on the newest 22, 24 and 26, and once more
  in UTC;
- `npm audit --omit=dev --audit-level=high` and `npm audit signatures`, also every Monday, so that a new advisory
  against a dependency shows even in a quiet week;
- a clean install of the packed package in an empty project, which compiles the examples of the documents and imports
  every entry with TypeScript 5.2.2, 6.0 and 7, and loads every entry with `import` and `require` on Node.js 22.12.0,
  Bun and Deno (`scripts/create-consumer.mjs` writes that project);
- actionlint and zizmor on the files of `.github/workflows`.

`npm run test:mutation` runs Stryker, which changes the code of `src/` one small step at a time and lists the changes
that no test catches. It is much slower than the other checks, so it is not part of `npm run verify`: GitHub Actions
runs it every month, and on demand, in eight parts, and keeps their reports.

## Releasing

The maintainer releases from `main`, with a tag signed by an SSH key that the GitHub account owning the repository lists
as a signing key. CD has no npm token: npm trusts the file `.github/workflows/continuous-deployment-workflow.yml` and
its environment `npm` (trusted publishing). Renaming the file or the environment needs a new trusted publisher on
npmjs.com.

To sign, add the SSH key to the GitHub account as a signing key, in Settings, SSH and GPG keys, and tell git to sign
with it in the clone:

```bash
git config gpg.format ssh
git config user.signingkey ~/.ssh/<key>.pub
```

1. On `develop`, in a pull request, set the version with `npm version <version> --no-git-tag-version`, and turn
   `## [Unreleased]` of CHANGELOG.md into `## [<version>][v<version>] - <YYYY-MM-DD>`, with the link of the version at
   the end of the file and a new, empty `## [Unreleased]` above it. The heading must end with the date of the release:
   CD stops otherwise.
2. After the merge, bring `main` to the release commit with a fast-forward, and wait for CI to pass on it:

   ```bash
   git switch main
   git merge --ff-only develop
   git push origin main
   ```

3. Sign a tag of that commit and push the tag:

   ```bash
   git tag -s v<version> -m v<version>
   git push origin v<version>
   ```

4. CD checks that an SSH signing key of the GitHub account owning the repository signed the tag, that the tag matches
   the version of `package.json`, that the commit is on `main` and that CHANGELOG.md dates the version; then it runs
   `npm audit signatures`, `npm audit --omit=dev --audit-level=high` and `npm run verify`. It packs the package with
   `scripts/pack.mjs`, publishes the tarball on npm with provenance (dist-tag `latest`, or `next` for a prerelease), and
   then publishes the GitHub release with the notes of the version, the tarball, its SBOM in CycloneDX format and
   `SHA256SUMS`.
5. Check the provenance with `npm view @kken94/class-transformer@<version> dist.attestations`, and the dist-tags with
   `npm view @kken94/class-transformer dist-tags`.

Two GitHub settings keep a release as it was published. A ruleset on the tags `v*` refuses to move a tag or to
force-push one, and lets a tag be deleted, for the case below. Releases are immutable: once a release is published, its
tag can be neither moved nor deleted, its assets cannot change, and if the release is deleted no release can use its tag
again; only its title and its notes can still change. A release with a mistake is fixed by the next version.

When a run fails:

- A tag is never moved or reused, but for a tag that CD refused for its signature, before anything else ran: delete it,
  locally and on GitHub with `git push origin :refs/tags/v<version>`, and sign the same commit again.
- If CD fails after that check and before it publishes the version on npm, nothing was published. Re-run the failed jobs
  when the cause is outside the repository, such as the network; else fix it on `develop` and release the next version.
- If the job that publishes on npm fails, re-run the failed jobs: when npm received the version, the job finds it there,
  with the same tarball, and goes on.
- If only the GitHub release fails, delete the partial draft, if there is one, and re-run the failed job.

## License

Contributions are released under the [MIT License](LICENSE) of the project.
