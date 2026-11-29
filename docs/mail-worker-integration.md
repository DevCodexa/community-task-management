# Mail Worker integration (#26)

Authoritative producer: codelovingcat/community-task-management. General delivery
consumer: codelovingcat/OrionTeamMailWorker (shared project vbokappwelyrvoxnkigp).
The existing Task Manager email-worker contains a general queue implementation
too; do not enable both general consumers independently. Speaker delivery uses
speaker_email_queue and is not processed by OrionTeamMailWorker's general queue.

## Source verification and deployment gate

- Worker PR #8: verified server operator authorization via app_metadata.mail_role.
- Worker PR #9: removed tracked environment files and added secret scanning.
- Worker PR #10: server-only queue processing and cron authorization.
- Worker PR #12: authenticated dashboard, recipient search and template operations,
  non-secret settings allowlist and admin-only settings writes.
- This repository's new full-schema test executes real welcome, task assignment,
  organization and birthday triggers with disposable data, validates template
  parameters and recipients, checks browser denial and conditional claim behavior.
  Fixture templates are enabled ONLY in the isolated test; no real send occurs.

The queue's pending/sent/failed statuses, retry fields, claim token, claim timestamp,
idempotency key and send logs remain the shared contract. Worker PR #10 documents
that hosted claim columns were missing at its last inspection; verify before any
migration and use the existing authoritative migration (20261104204533) only
through a reviewed rollout. Do not blindly replay the migration chain.
Task reminder outbox from #85 is intentionally separate and not consumed by the
worker. No legacy assignment trigger cutover or task reminder delivery is enabled.

## Still open

Worker #4 (independent consumer contract tests, active provider template checks),
#7 (manual send idempotency, quota/ambiguous delivery recovery) and #6 (release
readiness) remain. Review manual_emails legacy Admin RLS: the baseline allows
Task Manager admins to access history directly, unlike the other operational
tables. Before restricting it further, verify all consumers use the server API;
do not silently change hosted grants. Verify intended mail operator assignments,
actual hosted schema/roles and live cross-repository behavior on staging.
Configure one scheduler and review existing pending jobs before enabling delivery.

No database migration, credential/role changes, mail delivery, or deployment
was performed by this PR. Keep #26 open until end-to-end integration gates pass.
