# Security policy

## Supported versions

Security fixes go into the latest release of `@kken94/class-transformer`. The original package, `class-transformer` on
npm, is a separate project: report its vulnerabilities to
[typestack/class-transformer](https://github.com/typestack/class-transformer).

## Reporting a vulnerability

Do not open a public issue. Report the vulnerability privately on GitHub: open the
[Security tab](https://github.com/kKen94/class-transformer/security) of the repository and choose **Report a
vulnerability**.

Include the affected version, a description of the problem and, if you can, a minimal reproduction. The fix is released
together with a GitHub security advisory that credits the reporter, unless they prefer otherwise.

## Verifying a release

Every release is built from this repository on GitHub Actions and published on npm with provenance, from a tag that the
maintainer signed with an SSH key of their GitHub account: the release workflow refuses any other tag.

- In a project that installs the package, `npm audit signatures` checks the registry signatures and the provenance
  attestations of the installed packages.
- `npm view @kken94/class-transformer@<version> dist.attestations` shows the attestations of a version.
- Each [GitHub release](https://github.com/kKen94/class-transformer/releases) carries the published tarball, its
  software bill of materials (SBOM) in CycloneDX format, which lists the production dependencies, and the SHA-256
  checksums of both in `SHA256SUMS`.
