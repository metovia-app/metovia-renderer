# Release

Build with the committed lockfile. CI runs lint, type checking, unit and
browser tests, then installs the packed artifacts into an independent test
project. The packages are released independently. Update the package
version and its changelog for every new release.

## First release

1. Merge the reviewed renderer PR.
2. Verify that your npm account owns the `@metovia` scope or can create public
   packages in the organization. A registry 404 does not establish ownership.
3. Build, pack and test from the reviewed `main` commit. An authorized publisher
   signs in to npm and stages each new tarball with
   `npm stage publish <tarball> --access public`. Use npm 11.15.0 or later.
   The Author Renderer tarball for 1.0.0 is
   `.audit/tarballs/metovia-author-renderer-1.0.0.tgz`.
4. Review the staged version under **Staged Packages** on npm and approve it
   with 2FA. A new package may appear as `0.0.0-stage` during review.
   Verify that the exact approved version is publicly installable before
   changing the consumer branches.
5. Configure a trusted publisher for each package on npm using repository
   `metovia-app/metovia-renderer`, workflow `release.yml` and stage-only
   permissions. Finish the first OIDC stage/publish within npm's activation
   window.

Run **Stage npm release** on `main` with **Verify OIDC** enabled to check
the token exchanges against the built release tarballs in one run.
This dry run leaves the staged and published versions unchanged. Use any
valid renderer and version in the dispatch form. npm's activation window
still applies to the first actual OIDC publish.

## Subsequent releases

Run **Stage npm release** on `main` with exactly one package and its expected
version. The workflow tests the packages, then stages the selected tarball
using OIDC. Approve with 2FA and verify an unauthenticated install of the new
version. Never overwrite an immutable version. Merge and deploy each consumer
only after its selected versions resolve on the public registry.

See [npm staged publishing](https://docs.npmjs.com/staged-publishing/) and
[trusted publishing](https://docs.npmjs.com/trusted-publishers/).
