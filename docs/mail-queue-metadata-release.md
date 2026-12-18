# NotifyFlow queue metadata rollout

- Apply `20261218220000_mail_queue_metadata.sql` only after merging/reviewing this PR. Existing historical rows stay untouched. For pending zero-attempt legacy jobs the current eligible time may be shown; previously attempted records with unknown initial plan display an em dash.
- New metadata records the first eligibility time (not a guaranteed cron execution time); retry timing stays separate.
- Keep the legacy superseded error string and existing atomic claim/reenqueue logic; cancellation_reason captures observable state at the transition, never reconstructs old history.
- Merge NotifyFlow UI/API companion after schema is available. Verify migration using column/trigger catalog and synthetic fixture tests, then manually publish worker. Do not replay failed mail.
- Release prerequisite: old live portal_mail_message/claim/sync functions still omit the overdue template; 20261210155000_task_deadline_notices.sql is a separate rollout requiring worker paused and review of overdue queue. Do not run blindly.

## Manual release checklist (18 December 2026)

1. Zentra main at audit: e334480b35bfac65b788945e3f5d57aa93945ee7; merge #464 only after CI. NotifyFlow main: e64dface32410dbcdc6d8d7508aa03d34937af1d; merge companion #77 only after CI. These are source refs, not deployment instructions.
2. Existing live idea_catalog and scoped mail link migrations are already applied. The new queue metadata migration is not. Existing live event capacity is present, but public consent/content, owner cancellation, auto-page, guest registration, and check-in list capabilities were absent in the latest release audit. Reconcile exact SQL before applying in dependency order; do not expose anonymous registration until consent config and scoped authorization/capacity tests pass. Keep all previously issued tickets.
3. Mail Worker live task deadline function is older than source; do not run the overdue backfill with automatic sending enabled. Plan a controlled pause, review resulting eligible notices and restore original switch only after verification. Check production settings, do not disclose credentials.
4. Review upstream compare (preserve DevCodexa and Orion upstream-only changes, especially dependency fixes). Owner creates/merges transfer PRs; integration previously returned 403 for upstream writes. Do not force-push or replace an upstream main tree.
5. Deploy management, member portal and worker independently, with verified root directory/commit. Keep member portal automatic deployments disabled. Verify alias-served SHAs, schema, real user browser flows, existing draft/role permissions, Google Calendar links, and an explicitly authorized test mail from queue to Brevo to scoped task view. No replay of historical mail; expired/reassigned links must be rejected.
