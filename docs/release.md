# Release

Build with the committed lockfile. CI runs lint, type checking, unit and
browser tests, then installs the packed artifacts into an independent test
project. The four packages are released independently. Update the package
version and its changelog for every new release.

## First release

1. Merge the reviewed renderer PR.
2. Verify that your npm account owns the `@metovia` scope or can create public
   packages in the organization. A registry 404 does not establish ownership.
3. Build, pack and test from the reviewed `main` commit. An authorized publisher
   stages each new tarball with `npm stage publish <tarball> --access public`
   using an authenticated npm CLI that supports staged publishing, then reviews
   and approves the packages with 2FA on npm. Verify all four exact versions
   are publicly installable before changing the consumer branches.
4. Configure a trusted publisher for each package on npm using repository
   `metovia-app/metovia-renderer`, workflow `release.yml` and stage-only
   permissions. Finish the first OIDC stage/publish within npm's activation
   window.

## Subsequent releases

Run **Stage npm release** on `main` with exactly one package and its expected
version. The workflow tests the packages, then stages the selected tarball
using OIDC. Approve with 2FA and verify an unauthenticated install of the new
version. Never overwrite an immutable version. Merge and deploy each consumer
only after its selected versions resolve on the public registry.

See [npm staged publishing](https://docs.npmjs.com/staged-publishing/) and
[trusted publishing](https://docs.npmjs.com/trusted-publishers/).
