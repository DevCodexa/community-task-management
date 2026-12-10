# Continuous integration

The `Build and test applications` GitHub Actions workflow runs for pull
requests targeting `main` and pushes to `main`. It installs from the
lockfiles and uses Node 20 for the frontend and Node 24 for the email-worker.
The workflow token only has `contents: read`.

The frontend job audits production dependencies at the high/critical threshold,
runs the strict TypeScript check, a focused ESLint correctness gate, notification tests, the Vite production build,
and the listed Node-based regression and isolated PostgreSQL policy tests. Run
the type-check locally with:

```sh
npm ci
npm run typecheck
npm run lint
```

`typecheck` uses the existing `tsconfig.json` settings for the `src` tree,
including strict mode and unused-local/parameter checks. ESLint covers the
frontend and serverless API with a small set of correctness rules and the React
rules of hooks; it does not yet enforce style, effect dependencies, or worker code. The worker's `npm test`
separately builds its TypeScript and runs worker tests. The current check does
not type-check test files.

The security gate checks production dependencies only; moderate findings and
development-dependency advisories do not fail it. Run `npm audit` separately
to review those findings. A registry outage may also fail the audit step; inspect
the job log and advisory before changing dependencies.

Workflow failures report the failing step in the PR checks. Fix the underlying
error and push another commit; do not disable the check to make a PR pass.
The workflow alone cannot enforce merge blocking: a repository administrator
must configure required status checks and branch protection for `main`.
That remaining setting is tracked in
[#18](https://github.com/codelovingcat/community-task-management/issues/18).

## Proposed main branch protection (#18)

Verified on 2026-11-29: the main branch endpoint reports protected=false,
required status check enforcement off and an empty check list. The repository
rulesets endpoint returns an empty array. The detailed protection endpoint
returns HTTP 403 to the GitHub integration. No settings have been changed.

Repository owner: open Settings > Rules > Rulesets, or Settings > Branches
for classic branch protection. Target main only. Enable the rule, require a
pull request before merging, require branches to be up to date, require the
status checks listed below, block force pushes and deletions, and apply the
rule to administrators without an undocumented bypass. For a solo maintainer,
zero mandatory approvals with required PRs/checks is a workable initial policy;
if a second independent reviewer is available, require one approval and dismiss
stale approvals. The owner must choose the approval count before enabling it.

The following exact job names were observed successful on main commit
1101234048043f94098555258240f7c64175c253. Select the GitHub Actions app as
check source if the UI offers it; do not substitute workflow display names.

- Frontend production build
- Email worker tests and TypeScript build
- isolated-audit
- isolated-migration
- birthday-dedupe
- email-queue-logs
- org-delete
- member-mutation-tests
- notification-privacy
- isolated-health-tests
- announcement-delete
- core-rls
- complete-schema

Verify a fresh PR is blocked while checks are pending and after a failing check,
then becomes eligible after the required checks and chosen approval policy pass.
Confirm direct pushes, branch deletion and force pushes are disabled in the
rule settings; do not attempt destructive operations on main as a test.
Record the active rule and verification evidence in #18 before closing it.

### Emergency fixes and rollback

Prefer a short-lived hotfix branch and normal PR with all required checks. For
rollback, revert the offending merge through a PR (do not reset or force-push
main). Database changes need a separately reviewed forward/compensating migration
and backup/restore assessment; reverting Git does not undo hosted SQL. A Vercel
rollback can restore a previously verified compatible artifact, but must be
recorded and followed by a normal source fix. Any exceptional temporary rule
change requires owner authorization, a reason, time limit, and verification
that the original rule was restored. Do not leave a permanent bypass.
