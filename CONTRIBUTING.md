# Contributing

This is a maintained fork of [typestack/class-transformer](https://github.com/typestack/class-transformer), published on npm as `@kken94/class-transformer`.

## Issues

- Search the open and closed issues first.
- Use the issue forms: a bug report needs the version, the environment and a minimal reproduction.
- Report security vulnerabilities privately, as described in [SECURITY.md](SECURITY.md).

## Pull requests

1. For anything bigger than a small fix, open an issue first to agree on the approach.
2. Fork the repository and branch from `develop`.
3. Use the Node.js version in `.nvmrc` (`nvm use`), then run `npm ci`. Its `prepare` script installs a pre-commit hook that formats the staged files with Prettier.
4. Make the change with its tests. A bug fix comes with a test that fails without the fix.
5. Run the checks of the CI, which also build the package and check its exports:

   ```bash
   npm run verify
   ```

   The tests in `test/functional` run twice, with standard decorators and with `experimentalDecorators`. Put a test
   that applies to one implementation only in `test/standard-decorators` or `test/experimental-decorators`.

6. Open the pull request against `develop`. Its title becomes the commit message, so write it as a [Conventional Commit](https://www.conventionalcommits.org/), for example `fix: keep Date values in nested arrays`.

## License

Contributions are released under the [MIT License](LICENSE) of the project.
