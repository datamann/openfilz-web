# Dependency security update — 2026-12-16

Review finding F17. This change is based on the portable lockfile PR #33.

## Verified package tree

- Before: 22 npm-audited affected packages (2 critical, 3 high, 17 moderate).
- After: `npm audit --json` reports **0 vulnerabilities** across all severity levels, including development dependencies.
- The updated tree installs with peer dependency checks enabled; `legacy-peer-deps` is removed.
- Angular framework/Material move from 21 to 22.3.3, CLI/build/schematics to 22.3.1, TypeScript to 6.0.3, ngx-env builder to 22.1.0, Apollo Angular to 14.2, OIDC client to 22, Monaco to 0.58 and its Angular wrapper to 22, and Vitest to 4.1.12.
- Security overrides use DOMPurify 3.5.1, Undici 7.30.5, tar 8.1.9 and glob 15.0.5. These are locked and tested together.
- Supported Node versions follow Angular 22's requirements: 22.22.3+, 24.15+ or 26+ (within the ranges in package.json). CI selects Node 24.

## Angular migration and compatibility

The official `@angular/core` migration from 21.2.27 to 22.3.3 explicitly sets `ChangeDetectionStrategy.Eager` on existing components. This preserves the previous subscription/mutable-field rendering behavior: Angular 22 otherwise defaults to OnPush. The existing chat rendering test exposed this behavioral change before migration. See [Angular change detection documentation](https://angular.dev/best-practices/skipping-subtrees).

The Monaco editor options now carry the editor's construction-option type, and swipe-tab duration handling accepts Material's numeric duration as well as strings. Production compilation verifies these API changes. Six duration regressions cover numeric, string and split body/header values. The official migration also retains XHR for HTTP calls, preserving upload progress reporting, and migrates one optional-chain template expression.

## Audit coverage and embedded third-party code

`npm audit` covers npm's dependency graph; it does not inspect vendored code. Monaco 0.58.0 still embeds DOMPurify 3.4.17 in its distribution, independently of the patched npm package. The reported SAFE_FOR_TEMPLATES / IN_PLACE and function-based ADD_TAGS configurations are not enabled by this app's editor integration. No exploit through those configurations was demonstrated. Keep Monaco's embedded copy under review when upgrading; a zero npm audit is not a general penetration-test result.

The separate F01/F02 PRs fix the application's own HTML rendering trust boundaries. This dependency PR does not replace those fixes.

## Validation

The updated branch passes 191 tests in 20 files and a production build. The combined F01–F17 snapshot passes 277 tests in 36 files. A clean `npm ci` install, peer dependency check (`npm ls --depth=0`) and full npm audit all pass. Strict Angular compilation also passes in the combined snapshot. The PR workflow accepts feature-branch bases so stacked remediation PRs receive CI checks. Backend/OIDC/OnlyOffice integration flows still require a connected test environment.
