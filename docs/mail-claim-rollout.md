# Shared mail claim migration: controlled rollout (#106)

Owner: Community Task Management migration chain. Mail Worker rollout: [#17](https://github.com/codelovingcat/OrionTeamMailWorker/issues/17). Integration: #26. Ledger migration: #107.

## Current hosted drift (read-only, 2026-11-29)

- Shared Supabase project `vbokappwelyrvoxnkigp`. Original migration `20261104204533_email_delivery_claims.sql` is already committed; do not duplicate it. Production: 0/4 claim columns, 0/2 partial indexes, version missing. Latest recorded version `20261122195412`, later than the absent migration; history differs from repo. Both birthday cancellation and enqueue functions are not claim-aware, though EXECUTE is restricted to service_role.
- General queue had 69 sent and 10 pending records, speaker queue empty at inspection. No emails sent or schema changes performed. Existing table access restrictions intentional. No new grants to browser roles.
- `20261112195906_allow_birthdays_without_email.sql` is the latest repository birthday enqueue definition and requires claim columns. Do not overwrite a newer live function with an older version without comparing definitions and dependencies.

## Preflight and approved application

1. Pause all general/speaker consumers through an approved release plan; review upstream Render auto-deploy, queue counts, pending business intent and backups. Do not trigger worker endpoints. Take recoverable backups of schema and migration history using authorized tooling; compare full live catalog and migration history to repository and identify actual equivalent migrations, including subsequent birthday changes. Stop on unexplained drift. Do not run blanket db push, reset, mark all as applied, or replay unrelated migrations.
2. Execute the read-only `supabase/verification/email-delivery-claims.sql` on hosted project. Review exact index predicates/types and function definitions as well as counts. Before applying, compare actual function body and preserve all newer live behavior and privilege restrictions. Rehearse planned exact changes on an isolated restored/sanitized DB. Existing canonical SQL tested on disposable DB with existing jobs and durable claim locks.
3. After explicit production approval, use the shared DB owner's migration workflow to apply only reviewed missing schema/function changes in a transaction and reconcile history accurately. If existing migration is superseded, prepare reviewed forward reconciliation rather than blindly replaying. Never record a version merely to silence tooling. Ensure both birthday functions protect claims; do not drop claims to roll back, because provider outcomes may be ambiguous.
4. Run the same catalog query. Expected: valid_claim_columns=4, valid_claim_indexes=2, restricted_claim_aware_functions=2, restricted_queue_tables=2, claim_history_entries=1 after verified application/history reconciliation. These structural counts do not prove semantic equivalence or runtime authorization. Confirm queue row counts and no changes to recipient/payload/status, except independently approved operations. Revalidate producer behavior and service privileges using isolated tests; verify approved staged worker readiness after #107 and operator provisioning.
5. Keep scheduler disabled until Mail Worker #18 backlog review and deployment authorization. Production application remains open under Mail Worker #17; merging this PR only completes rollout preparation.

## CI

`node --test tests/mail-claim-rollout.test.mjs` uses real SQL in PGlite, including complete chain and pre-migration fixture with both queue types, repeated DDL, atomic claim predicate, and birthday cancellation preserving claimed jobs. No external service or provider credentials. Existing full PostgreSQL fresh-install workflow also executes the catalog query.

Also run the existing broader `supabase/audits/mail_worker_schema_gate.sql` from the integration work; it checks column grants and other protected operational tables. Both checks must pass; neither substitutes for live authenticated API verification.
