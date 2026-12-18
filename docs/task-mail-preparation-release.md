# Task mail preparation failure — #449

## Verified production findings (18 December 2026)
Read-only Supabase catalog inspection returned no functions named issue_task_mail_link, read_task_mail_link or consume_task_mail_link and no private.task_mail_links table. Last 24h contained one failed assignment with preparation error, another failed assignment with a different reason, and pending assignment/reminder. No recipient details, tokens or queued payloads were copied. Missing prerequisite confirmed, not necessarily the sole cause of every failure.

NotifyFlow main #72 requires scoped issuance. It must fail closed when the issuer is missing. Companion diagnostics: https://github.com/codelovingcat/notify-flow-mail-worker/pull/73.

## Manual release order
1. Run supabase/audits/task_mail_release_gate.sql (read-only); compare deployed schema and migration history. Confirm claimed queue fields, tasks/members, private session helper and permissions.
2. If absent, review and apply existing migrations in order; do not replay equivalent definitions:
   - 20261211000300_scoped_task_mail_links.sql
   - 20261216000900_single_use_task_mail_links.sql
   - 20261218210000_scoped_mail_account_guard.sql
3. Re-run audit: all five columns true. Verify issuer is service-role only, reader limited capability, one-use and wrong-account rejection.
4. Merge and manually release correct member portal and NotifyFlow versions. Verify canonical origin, no login prompt for new scoped link, task-specific preview, same-account authorized details. No anonymous workspace or full session.
5. With operator approval only, use controlled test recipient and verify provider acceptance, then reconcile failed queue items. Do not replay old/uncertain deliveries or bypass claim checks.
6. Review remaining registration and catalog migrations separately before management rollout.

No live schema change or email send was performed for this issue. Production acceptance remains outstanding.
